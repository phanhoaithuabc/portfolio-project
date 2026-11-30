import express from "express";

import bcrypt from "bcryptjs";
import multer from "multer";
import { readFile } from "node:fs/promises";

import { z } from "zod";
import {
  isPortfolioMediaReferenced,
  portfolioContactStatusSchema,
  portfolioContentSchema,
  type PortfolioContent,
} from "@portfolio/contracts";
import type { PortfolioRepository } from "./content.ts";
import {
  getPortfolioLocale,
  localizeProfile,
  localizePage,
  localizeProject,
} from "./localization.ts";
import {
  renderPortfolioPageDocument,
  renderProjectDocument,
} from "./project-page.ts";
import {
  MAX_PORTFOLIO_IMAGE_BYTES,
  type PortfolioMediaStore,
} from "./media.ts";
import { logger } from "../../../packages/observability/src/http.ts";
import {
  createAdminSessionRouter,
  type AdminSessionOptions,
} from "./admin-session.ts";
function editorCanSave(current: PortfolioContent, next: PortfolioContent) {
  if (JSON.stringify(current.profile) !== JSON.stringify(next.profile))
    return false;
  if (
    JSON.stringify(current.pages ?? []) !== JSON.stringify(next.pages ?? []) ||
    (current.projectLayout ?? "editorial") !==
      (next.projectLayout ?? "editorial")
  )
    return false;
  const nextProjects = new Map(
    next.projects.map((project) => [project.id, project]),
  );
  const currentProjects = new Map(
    current.projects.map((project) => [project.id, project]),
  );
  for (const project of current.projects.filter((item) => item.published)) {
    const updated = nextProjects.get(project.id);
    if (!updated || JSON.stringify(updated) !== JSON.stringify(project))
      return false;
  }
  for (const project of next.projects) {
    const before = currentProjects.get(project.id);
    if (
      (project.published && !before?.published) ||
      (before &&
        (project.featured !== before.featured ||
          project.sortOrder !== before.sortOrder ||
          (project.visibility ?? "public") !== (before.visibility ?? "public")))
    )
      return false;
  }
  return true;
}
function requireOwner(
  request: express.Request,
  response: express.Response,
  next: express.NextFunction,
) {
  if (request.session.role !== "owner")
    return response.status(403).json({ message: "Owner access required." });
  next();
}
export function createAdminRouter(
  repository: PortfolioRepository,
  mediaStore: PortfolioMediaStore,
  options: AdminSessionOptions,
) {
  const origin = new URL(options.origin).origin;
  const router = express.Router();
  router.use(createAdminSessionRouter(options));
  const features = express.Router();
  const imageUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_PORTFOLIO_IMAGE_BYTES, files: 1 },
  });
  features.get("/analytics", requireOwner, async (_request, response) => {
    try {
      response.json(await repository.listAnalytics());
    } catch (error) {
      logger.error({ error: String(error) }, "portfolio_analytics_read_failed");
      response.status(503).json({ message: "Unable to load analytics." });
    }
  });
  features.get(
    "/projects/:id/password",
    requireOwner,
    async (request, response) => {
      response.json({
        configured: Boolean(
          await repository.projectPasswordHash(String(request.params.id)),
        ),
      });
    },
  );
  features.put(
    "/projects/:id/password",
    requireOwner,
    express.json({ limit: "2kb" }),
    async (request, response) => {
      const input = z
        .object({ password: z.string().min(12).max(128) })
        .safeParse(request.body);
      if (!input.success)
        return response.status(400).json({
          message: "Use a project password between 12 and 128 characters.",
        });
      const content = await repository.read();
      if (!content.projects.some((project) => project.id === request.params.id))
        return response.sendStatus(404);
      await repository.setProjectPassword(
        String(request.params.id),
        await bcrypt.hash(input.data.password, 12),
      );
      response.sendStatus(204);
    },
  );
  features.delete(
    "/projects/:id/password",
    requireOwner,
    async (request, response) => {
      const content = await repository.read();
      if (!content.projects.some((project) => project.id === request.params.id))
        return response.sendStatus(404);
      await repository.setProjectPassword(String(request.params.id), null);
      response.sendStatus(204);
    },
  );
  features.get("/history", requireOwner, async (_request, response) => {
    try {
      response.json(await repository.listVersions());
    } catch (error) {
      logger.error({ error: String(error) }, "portfolio_history_failed");
      response.status(503).json({ message: "Unable to load version history." });
    }
  });
  features.get("/preview/:slug", async (request, response) => {
    try {
      const content = await repository.read();
      const project = content.projects.find(
        (item) => item.slug === request.params.slug,
      );
      if (!project) return response.sendStatus(404);
      const locale = getPortfolioLocale(request.query.lang);
      const template = await readFile(
        new URL("./project-page.html", import.meta.url),
        "utf8",
      );
      response
        .type("html")
        .set("Cache-Control", "no-store")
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
      logger.error({ error: String(error) }, "portfolio_preview_failed");
      response.status(503).send("Preview temporarily unavailable.");
    }
  });
  features.get("/preview-page/:slug", async (request, response) => {
    try {
      const content = await repository.read();
      const page = (content.pages ?? []).find(
        (item) => item.slug === request.params.slug,
      );
      if (!page) return response.sendStatus(404);
      const locale = getPortfolioLocale(request.query.lang);
      const template = await readFile(
        new URL("./project-page.html", import.meta.url),
        "utf8",
      );
      response
        .type("html")
        .set("Cache-Control", "no-store")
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
      logger.error({ error: String(error) }, "portfolio_preview_page_failed");
      response.status(503).send("Preview temporarily unavailable.");
    }
  });
  features.post(
    "/restore",
    requireOwner,
    express.json({ limit: "4kb" }),
    async (request, response) => {
      const input = z
        .object({
          targetRevision: z.number().int().nonnegative(),
          expectedRevision: z.number().int().nonnegative(),
        })
        .safeParse(request.body);
      if (!input.success)
        return response
          .status(400)
          .json({ message: "Invalid restore request." });
      const restored = await repository.restoreVersion(
        input.data.targetRevision,
        input.data.expectedRevision,
      );
      if (!restored)
        return response.status(409).json({
          message:
            "Content changed or that version is unavailable. Reload history.",
        });
      response.json(restored);
    },
  );
  features.get("/export", requireOwner, async (_request, response) => {
    try {
      response
        .type("application/json")
        .attachment("portfolio-content.json")
        .send(JSON.stringify(await repository.read(), null, 2));
    } catch (error) {
      logger.error({ error: String(error) }, "portfolio_export_failed");
      response
        .status(503)
        .json({ message: "Unable to export portfolio content." });
    }
  });
  features.post(
    "/import",
    requireOwner,
    express.json({ limit: "512kb" }),
    async (request, response) => {
      const imported = portfolioContentSchema.safeParse(request.body);
      if (!imported.success)
        return response.status(400).json({
          message: imported.error.issues
            .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
            .slice(0, 5)
            .join("; "),
        });
      const current = await repository.read();
      const saved = await repository.save({
        ...imported.data,
        revision: current.revision,
      });
      if (!saved)
        return response.status(409).json({
          message: "Content changed during import. Reload and retry.",
        });
      response.json(saved);
    },
  );
  features.get(
    "/contact-messages",
    requireOwner,
    async (_request, response) => {
      try {
        response.json(await repository.listContacts(100));
      } catch (error) {
        logger.error({ error: String(error) }, "portfolio_inbox_failed");
        response.status(503).json({ message: "Unable to load the inbox." });
      }
    },
  );
  features.patch(
    "/contact-messages/:id",
    requireOwner,
    express.json({ limit: "2kb" }),
    async (request, response) => {
      const input = z
        .object({ status: portfolioContactStatusSchema })
        .safeParse(request.body);
      if (!input.success)
        return response
          .status(400)
          .json({ message: "Invalid message status." });
      const message = await repository.updateContactStatus(
        String(request.params.id),
        input.data.status,
      );
      if (!message) return response.sendStatus(404);
      response.json(message);
    },
  );
  features.get("/media", async (_request, response) => {
    try {
      response.json(await mediaStore.list());
    } catch (error) {
      logger.error({ error: String(error) }, "portfolio_media_list_failed");
      response.status(503).json({ message: "Unable to load media." });
    }
  });
  features.post(
    "/media",
    imageUpload.single("image"),
    async (request, response) => {
      if (!request.file)
        return response
          .status(400)
          .json({ message: "Choose an image to upload." });
      try {
        response.status(201).json(await mediaStore.save(request.file.buffer));
      } catch (error) {
        response.status(400).json({
          message: error instanceof Error ? error.message : "Invalid image.",
        });
      }
    },
  );
  features.delete("/media/:id", requireOwner, async (request, response) => {
    const content = await repository.read();
    const file = (await mediaStore.list()).find(
      (item) => item.id === request.params.id,
    );
    if (!file) return response.sendStatus(404);
    if (isPortfolioMediaReferenced(content, file.url))
      return response.status(409).json({
        message: "This image is in use. Replace it before deleting.",
      });
    if (!(await mediaStore.remove(String(request.params.id))))
      return response.sendStatus(404);
    response.sendStatus(204);
  });
  router.use("/api/admin", features);
  router.get("/api/admin/content", async (_request, response) => {
    try {
      response.json(await repository.read());
    } catch {
      response.status(503).json({ message: "Unable to load content." });
    }
  });
  router.put(
    "/api/admin/content",
    express.json({ limit: "256kb" }),
    async (request, response) => {
      const content = portfolioContentSchema.safeParse(request.body);
      if (!content.success)
        return response.status(400).json({
          message: content.error.issues
            .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
            .slice(0, 5)
            .join("; "),
        });
      try {
        const previousContent = await repository.read();
        if (request.session.role === "editor") {
          if (!editorCanSave(previousContent, content.data))
            return response.status(403).json({
              message:
                "Editors may edit draft projects only; profile changes and publishing require the owner.",
            });
        }
        for (const project of content.data.projects.filter(
          (item) => item.visibility === "password",
        )) {
          if (!(await repository.projectPasswordHash(project.id)))
            return response.status(400).json({
              message: `Set a password for "${project.title}" before saving its private visibility.`,
            });
        }
        const saved = await repository.save(content.data);
        if (!saved)
          return response.status(409).json({
            message:
              "Content was changed in another session. Reload before saving.",
          });
        response.json(saved);
      } catch (error) {
        logger.error({ error: String(error) }, "portfolio_save_failed");
        response.status(503).json({ message: "Unable to save your changes." });
      }
    },
  );
  return router;
}
