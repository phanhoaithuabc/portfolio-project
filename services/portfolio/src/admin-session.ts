import express from "express";
import session from "express-session";
import { rateLimit } from "express-rate-limit";

import bcrypt from "bcryptjs";

import { randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";

declare module "express-session" {
  interface SessionData {
    authenticated?: boolean;
    csrf?: string;
    role?: "owner" | "editor";
  }
}
export interface AdminSessionOptions {
  origin: string;
  sessionSecret: string;
  sessionStore: session.Store;
  secureCookies: boolean;
  username: string;
  passwordHash?: string;
  editorUsername?: string;
  editorPasswordHash?: string;
}
export function createAdminSessionRouter(options: AdminSessionOptions) {
  const origin = new URL(options.origin).origin;
  const router = express.Router();
  router.use(
    "/api/admin",
    rateLimit({
      windowMs: 60000,
      limit: 120,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      message: { message: "Too many requests. Please try again shortly." },
    }),
    session({
      name: "portfolio.sid",
      secret: options.sessionSecret,
      store: options.sessionStore,
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        secure: options.secureCookies,
        sameSite: "strict",
        maxAge: 8 * 60 * 60 * 1000,
      },
    }),
  );
  router.use("/api/admin", (_request, response, next) => {
    response.set("Cache-Control", "no-store");
    next();
  });
  router.get("/api/admin/session", (request, response) => {
    request.session.csrf ??= randomBytes(32).toString("hex");
    response.json({
      authenticated: Boolean(request.session.authenticated),
      role:
        request.session.role ??
        (request.session.authenticated ? "owner" : null),
      csrf: request.session.csrf,
      configured: Boolean(options.passwordHash || options.editorPasswordHash),
    });
  });
  router.use("/api/admin", (request, response, next) => {
    if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return next();
    const received = Buffer.from(request.get("X-CSRF-Token") ?? "");
    const expected = Buffer.from(request.session.csrf ?? "");
    if (
      request.get("Origin") !== origin ||
      !expected.length ||
      received.length !== expected.length ||
      !timingSafeEqual(received, expected)
    )
      return response.status(403).json({
        message: "Security check failed. Refresh the page and try again.",
      });
    next();
  });
  router.post(
    "/api/admin/login",
    rateLimit({
      windowMs: 15 * 60000,
      limit: 5,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      message: {
        message: "Too many sign-in attempts. Try again in 15 minutes.",
      },
    }),
    express.json({ limit: "4kb" }),
    async (request, response) => {
      if (!options.passwordHash && !options.editorPasswordHash)
        return response
          .status(503)
          .json({ message: "Admin credentials have not been configured." });
      const credentials = z
        .object({
          username: z.string().min(1).max(100),
          password: z.string().min(1).max(72),
        })
        .safeParse(request.body);
      if (
        !credentials.success ||
        Buffer.byteLength(credentials.data.password) > 72
      )
        return response.status(400).json({ message: "Invalid login details." });
      const users = [
        {
          username: options.username,
          passwordHash: options.passwordHash,
          role: "owner" as const,
        },
        {
          username: options.editorUsername,
          passwordHash: options.editorPasswordHash,
          role: "editor" as const,
        },
      ];
      const user = users.find(
        (candidate) =>
          candidate.username === credentials.data.username &&
          candidate.passwordHash,
      );
      const matched = user?.passwordHash
        ? await bcrypt.compare(credentials.data.password, user.passwordHash)
        : false;
      if (!matched || !user)
        return response
          .status(401)
          .json({ message: "Username or password is incorrect." });
      request.session.regenerate((error) => {
        if (error)
          return response
            .status(503)
            .json({ message: "Unable to create a session." });
        request.session.authenticated = true;
        request.session.role = user.role;
        request.session.csrf = randomBytes(32).toString("hex");
        request.session.save((saveError) =>
          saveError
            ? response
                .status(503)
                .json({ message: "Unable to save the session." })
            : response.json({
                authenticated: true,
                role: user.role,
                csrf: request.session.csrf,
              }),
        );
      });
    },
  );
  router.use("/api/admin", (request, response, next) => {
    if (!request.session.authenticated)
      return response.status(401).json({ message: "Please sign in." });
    request.session.role ??= "owner";
    next();
  });
  router.post("/api/admin/logout", (request, response) => {
    request.session.destroy((error) => {
      if (error)
        return response.status(503).json({ message: "Unable to sign out." });
      response
        .clearCookie("portfolio.sid", {
          httpOnly: true,
          sameSite: "strict",
          secure: options.secureCookies,
        })
        .json({ authenticated: false });
    });
  });
  return router;
}
