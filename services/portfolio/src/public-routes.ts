import express from "express";

import { rateLimit } from "express-rate-limit";

import bcrypt from "bcryptjs";

import { readFile } from "node:fs/promises";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { portfolioContactSchema } from "@portfolio/contracts";
import type { PortfolioRepository } from "./content.ts";
import {
  getPortfolioLocale,
  localizeProfile,
  localizePage,
  localizeProject,
} from "./localization.ts";
import {
  renderProjectPasswordDocument,
  renderPortfolioPageDocument,
  renderProjectDocument,
} from "./project-page.ts";
import { type PortfolioMediaStore } from "./media.ts";
import { logger } from "../../../packages/observability/src/http.ts";
import type { AdminSessionOptions } from "./admin-session.ts";
export function createPublicRouter(
  repository: PortfolioRepository,
  mediaStore: PortfolioMediaStore,
  options: Pick<
    AdminSessionOptions,
    "origin" | "sessionSecret" | "secureCookies"
  >,
) {
  const origin = new URL(options.origin).origin;
  const router = express.Router();
  router.get("/media/:filename", async (request, response, next) => {
    try {
      const media = await mediaStore.read(String(request.params.filename));
      if (!media) return response.sendStatus(404);
      response
        .set("X-Content-Type-Options", "nosniff")
        .set("Cache-Control", "public,max-age=31536000,immutable")
        .type(media.type)
        .send(media.data);
    } catch (error) {
      next(error);
    }
  });
  router.get("/health", (_request, response) =>
    response.json({ status: "ok" }),
  );
  router.get("/ready", async (_request, response) => {
    try {
      await repository.ready();
      response.json({ status: "ready" });
    } catch {
      response.sendStatus(503);
    }
  });
  router.get("/api/portfolio", async (request, response) => {
    try {
      const content = await repository.read();
      const locale = getPortfolioLocale(request.query.lang);
      response.set("Cache-Control", "public, max-age=30").json({
        profile: localizeProfile(content.profile, locale),
        projects: content.projects
          .filter(
            (project) =>
              project.published &&
              (project.visibility ?? "public") === "public",
          )
          .sort((first, second) => first.sortOrder - second.sortOrder)
          .map((project) => localizeProject(project, locale)),
        pages: (content.pages ?? [])
          .filter((page) => page.published)
          .sort((first, second) => first.sortOrder - second.sortOrder)
          .map((page) => localizePage(page, locale)),
        projectLayout: content.projectLayout ?? "editorial",
      });
    } catch {
      response
        .status(503)
        .json({ message: "The portfolio is temporarily unavailable." });
    }
  });
  router.post(
    "/api/analytics",
    rateLimit({
      windowMs: 60_000,
      limit: 90,
      standardHeaders: "draft-7",
      legacyHeaders: false,
    }),
    express.json({ limit: "2kb" }),
    async (request, response) => {
      const hostPattern =
        /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i;
      const input = z
        .object({
          page: z
            .string()
            .regex(/^\/(?:|projects\/[a-z0-9-]{1,80}|pages\/[a-z0-9-]{1,80})$/),
          event: z.enum(["view", "outbound", "contact"]),
          referrerHost: z
            .string()
            .max(253)
            .refine((value) => value === "" || hostPattern.test(value))
            .default(""),
        })
        .safeParse(request.body);
      if (!input.success)
        return response
          .status(400)
          .json({ message: "Invalid analytics event." });
      try {
        await repository.recordAnalytics(input.data);
        response.sendStatus(204);
      } catch (error) {
        logger.error({ error: String(error) }, "portfolio_analytics_failed");
        response.sendStatus(503);
      }
    },
  );
  router.get("/sitemap.xml", async (_request, response) => {
    try {
      const content = await repository.read();
      const urls = content.projects
        .filter(
          (project) =>
            project.published && (project.visibility ?? "public") === "public",
        )
        .map(
          (project) =>
            `<url><loc>${origin}/projects/${encodeURIComponent(project.slug)}</loc></url>`,
        )
        .join("");
      const pageUrls = (content.pages ?? [])
        .filter((page) => page.published)
        .map(
          (page) =>
            `<url><loc>${origin}/pages/${encodeURIComponent(page.slug)}</loc></url>`,
        )
        .join("");
      response
        .type("application/xml")
        .set("Cache-Control", "public, max-age=300")
        .send(
          `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${origin}/</loc></url>${urls}${pageUrls}</urlset>`,
        );
    } catch (error) {
      logger.error({ error: String(error) }, "portfolio_sitemap_failed");
      response
        .status(503)
        .type("text")
        .send("Sitemap temporarily unavailable.");
    }
  });
  router.post(
    "/api/contact",
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 5,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      message: { message: "Too many messages. Please try again later." },
    }),
    express.json({ limit: "8kb" }),
    async (request, response) => {
      const body = request.body as Record<string, unknown>;
      if (typeof body.website === "string" && body.website.trim())
        return response.status(202).json({ submitted: true });
      const contact = portfolioContactSchema.safeParse(body);
      if (!contact.success)
        return response.status(400).json({
          message: contact.error.issues
            .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
            .slice(0, 4)
            .join("; "),
        });
      try {
        await repository.createContact(contact.data);
        response.status(201).json({ submitted: true });
      } catch (error) {
        logger.error({ error: String(error) }, "portfolio_contact_failed");
        response.status(503).json({ message: "Unable to save your message." });
      }
    },
  );
  router.get("/pages/:slug", async (request, response) => {
    try {
      const content = await repository.read();
      const page = (content.pages ?? []).find(
        (item) => item.slug === request.params.slug && item.published,
      );
      if (!page) return response.sendStatus(404);
      const locale = getPortfolioLocale(request.query.lang);
      const template = await readFile(
        new URL("./project-page.html", import.meta.url),
        "utf8",
      );
      response
        .type("html")
        .set("Cache-Control", "public, max-age=60")
        .send(
          renderPortfolioPageDocument(
            template,
            localizeProfile(content.profile, locale),
            localizePage(page, locale),
            origin,
            locale,
          ),
        );
    } catch (error) {
      logger.error({ error: String(error) }, "portfolio_page_failed");
      response.status(503).send("Portfolio temporarily unavailable.");
    }
  });
  router.get("/projects/:slug", async (request, response) => {
    try {
      const content = await repository.read();
      const project = content.projects.find(
        (item) => item.slug === request.params.slug && item.published,
      );
      if (!project) return response.sendStatus(404);
      const locale = getPortfolioLocale(request.query.lang);
      if ((project.visibility ?? "public") === "password") {
        const passwordHash = await repository.projectPasswordHash(project.id);
        const token = (request.get("Cookie") ?? "")
          .split(";")
          .map((part) => part.trim())
          .find((part) => part.startsWith("portfolio.project."))
          ?.split("=")
          .slice(1)
          .join("=");
        const parts = token?.split(".");
        const expires = Number(parts?.[0]);
        const payload = `${project.slug}.${expires}.${passwordHash ?? "missing"}`;
        const expected = createHmac("sha256", options.sessionSecret)
          .update(payload)
          .digest("hex");
        const received = Buffer.from(parts?.[1] ?? "");
        const expectedBytes = Buffer.from(expected);
        const valid =
          Boolean(passwordHash) &&
          Number.isSafeInteger(expires) &&
          expires > Date.now() &&
          received.length === expectedBytes.length &&
          timingSafeEqual(received, expectedBytes);
        if (!valid) {
          const template = await readFile(
            new URL("./project-page.html", import.meta.url),
            "utf8",
          );
          return response
            .status(401)
            .type("html")
            .set("Cache-Control", "no-store")
            .send(renderProjectPasswordDocument(template, project, locale));
        }
      }
      const template = await readFile(
        new URL("./project-page.html", import.meta.url),
        "utf8",
      );
      response
        .type("html")
        .set(
          "Cache-Control",
          (project.visibility ?? "public") === "public"
            ? "public, max-age=60"
            : "no-store",
        )
        .send(
          renderProjectDocument(
            template,
            localizeProfile(content.profile, locale),
            localizeProject(project, locale),
            origin,
            locale,
          ),
        );
    } catch (error) {
      logger.error({ error: String(error) }, "portfolio_project_page_failed");
      response.status(503).send("Portfolio temporarily unavailable.");
    }
  });
  router.post(
    "/projects/:slug/access",
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 8,
      standardHeaders: "draft-7",
      legacyHeaders: false,
    }),
    express.urlencoded({ extended: false, limit: "2kb" }),
    async (request, response) => {
      try {
        const content = await repository.read();
        const project = content.projects.find(
          (item) =>
            item.slug === request.params.slug &&
            item.published &&
            item.visibility === "password",
        );
        if (!project) return response.sendStatus(404);
        const password =
          typeof request.body?.password === "string"
            ? request.body.password
            : "";
        const hash = await repository.projectPasswordHash(project.id);
        if (
          !hash ||
          Buffer.byteLength(password) > 128 ||
          !(await bcrypt.compare(password, hash))
        ) {
          const locale = getPortfolioLocale(request.query.lang);
          const template = await readFile(
            new URL("./project-page.html", import.meta.url),
            "utf8",
          );
          return response
            .status(401)
            .type("html")
            .set("Cache-Control", "no-store")
            .send(renderProjectPasswordDocument(template, project, locale));
        }
        const expires = Date.now() + 8 * 60 * 60 * 1000;
        const payload = `${project.slug}.${expires}.${hash}`;
        const signature = createHmac("sha256", options.sessionSecret)
          .update(payload)
          .digest("hex");
        const cookie = `portfolio.project.${project.slug}=${expires}.${signature}; HttpOnly; SameSite=Lax; Path=/projects/${encodeURIComponent(project.slug)}; Max-Age=28800${options.secureCookies ? "; Secure" : ""}`;
        response
          .set("Set-Cookie", cookie)
          .redirect(
            303,
            `/projects/${encodeURIComponent(project.slug)}?lang=${getPortfolioLocale(request.query.lang)}`,
          );
      } catch (error) {
        logger.error(
          { error: String(error) },
          "portfolio_private_project_access_failed",
        );
        response.status(503).send("Portfolio temporarily unavailable.");
      }
    },
  );
  return router;
}
