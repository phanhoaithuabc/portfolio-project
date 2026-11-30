import { Eye } from "lucide-react";
import type { PortfolioProject } from "@portfolio/contracts";

import { type PortfolioMediaFile } from "../lib/api";
import { Field, TagField } from "./Fields";
import { SectionEditor } from "./SectionEditor";

const projectFields: {
  key:
    | "title"
    | "slug"
    | "category"
    | "year"
    | "summary"
    | "description"
    | "coverImage"
    | "liveUrl"
    | "repositoryUrl"
    | "seoTitle"
    | "seoDescription"
    | "ogImage"
    | "coverImageAlt";
  label: string;
  multiline?: boolean;
  required?: boolean;
}[] = [
  { key: "title", label: "Project name", required: true },
  { key: "slug", label: "Slug", required: true },
  { key: "category", label: "Category", required: true },
  { key: "year", label: "Year", required: true },
  { key: "summary", label: "Summary", multiline: true, required: true },
  {
    key: "description",
    label: "Case study",
    multiline: true,
    required: true,
  },
  { key: "coverImage", label: "Cover image URL" },
  { key: "coverImageAlt", label: "Cover image alt text" },
  { key: "liveUrl", label: "Live project URL" },
  { key: "repositoryUrl", label: "Repository URL" },
  { key: "seoTitle", label: "Search title" },
  { key: "seoDescription", label: "Search description", multiline: true },
  { key: "ogImage", label: "Social preview image URL" },
];
export function ProjectEditor({
  project,
  media,
  pending,
  isOwner,
  onChange,
  onTranslationChange,
  password,
}: {
  project: PortfolioProject;
  media: PortfolioMediaFile[];
  pending: boolean;
  isOwner: boolean;
  onChange: <Key extends keyof PortfolioProject>(
    key: Key,
    value: PortfolioProject[Key],
  ) => void;
  onTranslationChange: <
    Key extends keyof NonNullable<PortfolioProject["translations"]>["vi"],
  >(
    key: Key,
    value: NonNullable<PortfolioProject["translations"]>["vi"][Key],
  ) => void;
  password: {
    value: string;
    configured: boolean;
    onChange: (value: string) => void;
    onSave: () => Promise<void>;
    onRemove: () => Promise<void>;
  };
}) {
  return (
    <>
      <div className="project-publishing">
        <label>
          <input
            type="checkbox"
            checked={project.published}
            disabled={!isOwner}
            onChange={(event) => onChange("published", event.target.checked)}
          />{" "}
          Published
        </label>
        <label>
          <input
            type="checkbox"
            checked={project.featured}
            disabled={!isOwner}
            onChange={(event) => onChange("featured", event.target.checked)}
          />{" "}
          Featured
        </label>
        <label className="order-input">
          Order{" "}
          <input
            aria-label="Project sort order"
            type="number"
            min={0}
            max={1000}
            disabled={!isOwner}
            value={project.sortOrder}
            onChange={(event) =>
              onChange("sortOrder", Number(event.target.value))
            }
          />
        </label>
        <a
          className="text-button preview-project"
          href={`/api/admin/preview/${encodeURIComponent(project.slug)}?lang=en`}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Eye size={15} /> Preview draft
        </a>
      </div>
      <div className="editor-fields">
        {projectFields.map((field) => (
          <Field
            key={`${project.id}:${field.key}`}
            label={field.label}
            value={project[field.key] ?? ""}
            onChange={(value) => onChange(field.key, value)}
            multiline={field.multiline}
            required={field.required}
          />
        ))}
        <TagField
          key={`${project.id}:${project.tags.join("|")}`}
          label="Technologies (comma separated)"
          values={project.tags}
          onChange={(value) => onChange("tags", value)}
        />
        <div className="editor-translation field-wide">
          <span className="small-label">VIETNAMESE PROJECT</span>
          <div className="editor-fields">
            <Field
              label="Title"
              value={project.translations?.vi?.title ?? ""}
              onChange={(value) => onTranslationChange("title", value)}
            />
            <Field
              label="Category"
              value={project.translations?.vi?.category ?? ""}
              onChange={(value) => onTranslationChange("category", value)}
            />
            <Field
              label="Summary"
              value={project.translations?.vi?.summary ?? ""}
              multiline
              onChange={(value) => onTranslationChange("summary", value)}
            />
            <Field
              label="Case study"
              value={project.translations?.vi?.description ?? ""}
              multiline
              onChange={(value) => onTranslationChange("description", value)}
            />
            <Field
              label="Technologies (comma separated)"
              value={project.translations?.vi?.tags?.join(", ") ?? ""}
              onChange={(value) =>
                onTranslationChange(
                  "tags",
                  value
                    .split(",")
                    .map((tag) => tag.trim())
                    .filter(Boolean),
                )
              }
            />
          </div>
        </div>
        <label className="editor-field field-wide">
          Project visibility
          <select
            disabled={!isOwner}
            value={project.visibility ?? "public"}
            onChange={(event) =>
              onChange(
                "visibility",
                event.target.value as PortfolioProject["visibility"],
              )
            }
          >
            <option value="public">Public and listed</option>
            <option value="unlisted">Unlisted, direct link only</option>
            <option value="password">Password protected</option>
          </select>
        </label>
        {project.visibility === "password" && (
          <div className="private-project-controls field-wide">
            <label>
              New private-project password
              <input
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                value={password.value}
                onChange={(event) => password.onChange(event.target.value)}
              />
            </label>
            <button
              type="button"
              className="button secondary"
              disabled={!password.value.trim() || pending}
              onClick={() => void password.onSave()}
            >
              {password.configured ? "Change password" : "Set password"}
            </button>
            {password.configured && (
              <button
                type="button"
                className="text-button danger"
                disabled={pending}
                onClick={() => void password.onRemove()}
              >
                Remove password
              </button>
            )}
            <span className="field-help">
              Passwords are stored as a hash, never in exported portfolio
              content.
            </span>
          </div>
        )}
        <SectionEditor
          sections={project.sections ?? []}
          translations={project.translations?.vi?.sections ?? []}
          media={media}
          onChange={(sections) => onChange("sections", sections)}
          onTranslationsChange={(sections) =>
            onTranslationChange("sections", sections)
          }
        />
      </div>
      {project.coverImage && (
        <div className="editor-cover-preview">
          <span className="small-label">COVER PREVIEW</span>
          <img
            src={project.coverImage}
            alt={`${project.title} cover preview`}
          />
        </div>
      )}
    </>
  );
}
