import express, {
  type Request,
  type Response,
  type NextFunction,
} from "express";

import helmet from "helmet";

import type { PortfolioRepository } from "./content.ts";

import { FilePortfolioMediaStore, type PortfolioMediaStore } from "./media.ts";
import {
  instrument,
  logger,
} from "../../../packages/observability/src/http.ts";
import { createPublicRouter } from "./public-routes.ts";
import { createAdminRouter } from "./admin-routes.ts";
import type { AdminSessionOptions } from "./admin-session.ts";
export interface PortfolioOptions extends AdminSessionOptions {
  trustProxy?: number;
  uploadDirectory?: string;
  mediaStore?: PortfolioMediaStore;
}
export function createPortfolioApp(
  repository: PortfolioRepository,
  options: PortfolioOptions,
) {
  if (options.sessionSecret.length < 32)
    throw new Error(
      "Portfolio session secret must have at least 32 characters",
    );
  const uploadDirectory =
    options.uploadDirectory ??
    process.env.PORTFOLIO_UPLOAD_DIR ??
    "data/uploads";
  const mediaStore =
    options.mediaStore ?? new FilePortfolioMediaStore(uploadDirectory);
  const app = express();
  app.disable("x-powered-by");
  if (options.trustProxy) app.set("trust proxy", options.trustProxy);
  app.use(helmet({ contentSecurityPolicy: false }));
  instrument(app, "portfolio-api");
  app.use(createPublicRouter(repository, mediaStore, options));
  app.use(createAdminRouter(repository, mediaStore, options));
  app.use((_request, response) =>
    response.status(404).json({ message: "Endpoint not found." }),
  );
  app.use(
    (
      error: unknown,
      _request: Request,
      response: Response,
      _next: NextFunction,
    ) => {
      const status =
        error && typeof error === "object" && "status" in error
          ? error.status
          : 500;
      if (status === 400 || status === 413)
        return response.status(status).json({
          message:
            status === 413 ? "Content is too large." : "Invalid request body.",
        });
      logger.error(
        { errorType: error instanceof Error ? error.name : "Error" },
        "portfolio_request_failed",
      );
      response.status(503).json({
        message: "The request could not be completed. Try again shortly.",
      });
    },
  );
  return app;
}
