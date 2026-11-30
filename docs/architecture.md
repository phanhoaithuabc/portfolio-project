# Portfolio Architecture

This project contains only the personal portfolio and content studio. Its npm workspaces are `apps/portfolio` (`@portfolio/web`) and `packages/contracts` (`@portfolio/contracts`). Observability helpers are vendored locally under `packages/observability`; no imports cross the project root.

```mermaid
flowchart LR
  Browser --> Web[React / Nginx]
  Web --> API[Express content and admin API]
  API --> Database[(SQLite on persistent disk)]
  API --> Media[Persistent uploaded media]
  API --> Telemetry[Metrics / traces]
```

Vite/Nginx proxy `/api`, `/projects`, `/pages`, `/media` and `/sitemap.xml` to the API. Public APIs expose published localized content; session-authenticated owner/editor routes enforce CSRF/origin checks. Editors work on drafts; owner tools manage inbox, media, revisions and import/export. Server-rendered project pages preserve escaped text and metadata.

SQLite owns content, revision history, contact inbox, project passwords, aggregate analytics and sessions. Node.js 24 provides the database engine through `node:sqlite`. WAL mode, a busy timeout and immediate write transactions protect revision checks; JSON documents are serialized as validated text. Production media can live in a private S3-compatible object store; the media PVC remains the local fallback and migration path. JSON preview is explicit, loopback-only development storage, never a production fallback.

Helm/Argo/Jenkins and optional Terraform are self-contained here. The API runs as one replica with a `Recreate` strategy. A migration init container and the API mount the same retained `portfolio-database` PVC. The web tier may scale separately. SQLite needs reliable local filesystem locking; do not put its WAL database on NFS or run independent replicas against separate files. There is no database network service or database namespace.

## Module responsibilities

| Area                                                               | Responsibility                                                                                                                                                                                             |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [app.ts](../services/portfolio/src/app.ts)                         | Composes middleware, injected storage, routers and final error handling. It does not implement feature handlers.                                                                                           |
| [public-routes.ts](../services/portfolio/src/public-routes.ts)     | Public content, media reads, contact/analytics intake, sitemap and server-rendered pages.                                                                                                                  |
| [admin-session.ts](../services/portfolio/src/admin-session.ts)     | Administrator sessions, sign-in/out, rate limiting, exact-origin/CSRF checks and authentication under `/api/admin`.                                                                                        |
| [admin-routes.ts](../services/portfolio/src/admin-routes.ts)       | Mounts session protection before studio routes; owns editor/owner authorization, revisions, inbox and media operations.                                                                                    |
| [content.ts](../services/portfolio/src/content.ts)                 | Seed content and the repository interface. SQLite and explicit file-preview implementations remain replaceable behind it.                                                                                  |
| [contracts](../packages/contracts/src)                             | Shared validation, content/analytics/media types and the media-reference predicate used by both browser and API.                                                                                           |
| [AdminPage.tsx](../apps/portfolio/src/admin/AdminPage.tsx)         | Studio session/loading state, draft orchestration and save/restore actions. Focused profile, project, page, media and owner-tool panels render typed props rather than implementing their own persistence. |
| [SectionEditor.tsx](../apps/portfolio/src/admin/SectionEditor.tsx) | Shared story-block editing for projects and custom pages.                                                                                                                                                  |
| [ContactForm.tsx](../apps/portfolio/src/public/ContactForm.tsx)    | Public contact form state and submission, separate from the public page layout.                                                                                                                            |

When adding a feature, keep HTTP details in its router, persistence behind `PortfolioRepository`, and reusable content rules in contracts. Add protected routes after session/CSRF middleware and apply owner checks where required. Keep uploads multipart: pass the session CSRF token, but let the browser set the content-type boundary. Media-deletion checks must include saved and unsaved page/project blocks and translated galleries, not just cover images.

Do not edit applied SQL migrations or remove Terraform state-migration declarations as part of code cleanup. Add new migrations and review infrastructure plans separately. See [Verification](verification.md) for the smallest relevant checks and full project gates.

See [Studio Setup](portfolio.md), [Deployment](deployment.md), and [Verification](verification.md).
