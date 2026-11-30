import { type FormEvent } from "react";
import { ArrowRight, Eye, FolderKanban, Plus, Trash2 } from "lucide-react";
import type { PortfolioPage } from "@portfolio/contracts";

import { type PortfolioMediaFile } from "../lib/api";
import { Field } from "./Fields";
import { SectionEditor } from "./SectionEditor";

export function PagesPanel({
  pages,
  selectedPageId,
  media,
  pending,
  onSelectPage,
  onAddPage,
  onDeletePage,
  onSave,
  onChange,
  onTranslationChange,
}: {
  pages: PortfolioPage[];
  selectedPageId: string;
  media: PortfolioMediaFile[];
  pending: boolean;
  onSelectPage: (id: string) => void;
  onAddPage: () => void;
  onDeletePage: () => void;
  onSave: (event: FormEvent) => Promise<void>;
  onChange: <Key extends keyof PortfolioPage>(
    key: Key,
    value: PortfolioPage[Key],
  ) => void;
  onTranslationChange: <
    Key extends keyof NonNullable<PortfolioPage["translations"]>["vi"],
  >(
    key: Key,
    value: NonNullable<PortfolioPage["translations"]>["vi"][Key],
  ) => void;
}) {
  const page = pages.find((item) => item.id === selectedPageId);
  return (
    <main className="studio-content project-editor-layout">
      <aside className="project-sidebar">
        <div className="sidebar-heading">
          <span>YOUR PAGES</span>
          <button
            className="icon-button"
            title="New page"
            aria-label="New page"
            onClick={onAddPage}
          >
            <Plus size={19} />
          </button>
        </div>
        <div className="admin-project-list">
          {pages.map((item) => (
            <button
              key={item.id}
              className={selectedPageId === item.id ? "selected" : ""}
              onClick={() => onSelectPage(item.id)}
            >
              <span className="mini-cover">
                <FolderKanban size={18} />
              </span>
              <span>
                <strong>{item.title}</strong>
                <small>
                  <span
                    className={`status-dot ${item.published ? "published" : ""}`}
                  />
                  {item.published ? "Published" : "Draft"}
                </small>
              </span>
              <ArrowRight size={15} />
            </button>
          ))}
        </div>
        <button
          className="button secondary add-project-button"
          onClick={onAddPage}
        >
          <Plus size={16} /> New page
        </button>
      </aside>
      <form id="content-editor" className="content-editor" onSubmit={onSave}>
        <fieldset disabled={pending}>
          {page ? (
            <>
              <div className="editor-section-heading">
                <div>
                  <span className="section-index">CUSTOM PAGE</span>
                  <h1>{page.title}</h1>
                </div>
                <button
                  type="button"
                  className="icon-button delete-button"
                  title="Delete page"
                  aria-label="Delete page"
                  onClick={onDeletePage}
                >
                  <Trash2 size={18} />
                </button>
              </div>
              <div className="project-publishing">
                <label>
                  <input
                    type="checkbox"
                    checked={page.published}
                    onChange={(event) =>
                      onChange("published", event.target.checked)
                    }
                  />{" "}
                  Published
                </label>
                <label className="order-input">
                  Order{" "}
                  <input
                    aria-label="Page sort order"
                    type="number"
                    min={0}
                    max={1000}
                    value={page.sortOrder}
                    onChange={(event) =>
                      onChange("sortOrder", Number(event.target.value))
                    }
                  />
                </label>
                <a
                  className="text-button preview-project"
                  href={`/api/admin/preview-page/${encodeURIComponent(page.slug)}?lang=en`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Eye size={15} /> Preview page
                </a>
              </div>
              <div className="editor-fields">
                <Field
                  label="Page title"
                  value={page.title}
                  required
                  onChange={(value) => onChange("title", value)}
                />
                <Field
                  label="Navigation label"
                  value={page.navLabel}
                  required
                  onChange={(value) => onChange("navLabel", value)}
                />
                <Field
                  label="URL slug"
                  value={page.slug}
                  required
                  onChange={(value) => onChange("slug", value)}
                />
                <Field
                  label="Short introduction"
                  value={page.summary}
                  multiline
                  onChange={(value) => onChange("summary", value)}
                />
                <Field
                  label="Search title"
                  value={page.seoTitle ?? ""}
                  onChange={(value) => onChange("seoTitle", value)}
                />
                <Field
                  label="Search description"
                  value={page.seoDescription ?? ""}
                  multiline
                  onChange={(value) => onChange("seoDescription", value)}
                />
                <Field
                  label="Social preview image URL"
                  value={page.ogImage ?? ""}
                  onChange={(value) => onChange("ogImage", value)}
                />
                <SectionEditor
                  sections={page.sections}
                  translations={page.translations?.vi?.sections ?? []}
                  media={media}
                  onChange={(sections) => onChange("sections", sections)}
                  onTranslationsChange={(sections) =>
                    onTranslationChange("sections", sections)
                  }
                />
                <div className="editor-translation field-wide">
                  <span className="small-label">VIETNAMESE PAGE</span>
                  <div className="editor-fields">
                    <Field
                      label="Title"
                      value={page.translations?.vi?.title ?? ""}
                      onChange={(value) => onTranslationChange("title", value)}
                    />
                    <Field
                      label="Navigation label"
                      value={page.translations?.vi?.navLabel ?? ""}
                      onChange={(value) =>
                        onTranslationChange("navLabel", value)
                      }
                    />
                    <Field
                      label="Summary"
                      value={page.translations?.vi?.summary ?? ""}
                      multiline
                      onChange={(value) =>
                        onTranslationChange("summary", value)
                      }
                    />
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="editor-empty">
              <FolderKanban size={38} />
              <h2>Create a page for your work.</h2>
              <button
                type="button"
                className="button primary"
                onClick={onAddPage}
              >
                <Plus size={16} /> New page
              </button>
            </div>
          )}
        </fieldset>
      </form>
    </main>
  );
}
