import type { PortfolioContent, PortfolioProfile } from "@portfolio/contracts";

import { Field, TagField } from "./Fields";
const profileFields: {
  key: Exclude<keyof PortfolioProfile, "skills" | "translations">;
  label: string;
  multiline?: boolean;
  type?: string;
  required?: boolean;
}[] = [
  { key: "name", label: "Full name", required: true },
  { key: "role", label: "Role / focus", required: true },
  { key: "headline", label: "Headline", required: true },
  { key: "location", label: "Location" },
  { key: "intro", label: "Introduction", multiline: true, required: true },
  { key: "about", label: "About", multiline: true, required: true },
  { key: "heroImage", label: "Hero image URL" },
  { key: "email", label: "Contact email", type: "email" },
  { key: "githubUrl", label: "GitHub URL" },
  { key: "linkedinUrl", label: "LinkedIn URL" },
  { key: "resumeUrl", label: "Resume URL" },
  { key: "seoTitle", label: "Search title" },
  { key: "seoDescription", label: "Search description", multiline: true },
  { key: "ogImage", label: "Social preview image URL" },
  { key: "heroImageAlt", label: "Hero image alt text" },
  { key: "contactHeading", label: "Contact heading", required: true },
  {
    key: "contactText",
    label: "Contact text",
    multiline: true,
    required: true,
  },
];
export function ProfileEditor({
  profile,
  projectLayout,
  isOwner,
  onChange,
  onTranslationChange,
  onProjectLayoutChange,
}: {
  profile: PortfolioProfile;
  projectLayout: PortfolioContent["projectLayout"];
  isOwner: boolean;
  onChange: <Key extends keyof PortfolioProfile>(
    key: Key,
    value: PortfolioProfile[Key],
  ) => void;
  onTranslationChange: <
    Key extends keyof NonNullable<PortfolioProfile["translations"]>["vi"],
  >(
    key: Key,
    value: NonNullable<PortfolioProfile["translations"]>["vi"][Key],
  ) => void;
  onProjectLayoutChange: (layout: PortfolioContent["projectLayout"]) => void;
}) {
  return (
    <div className="editor-fields">
      {profileFields.map((field) => (
        <Field
          key={field.key}
          label={field.label}
          value={profile[field.key] ?? ""}
          onChange={(value) => onChange(field.key, value)}
          multiline={field.multiline}
          type={field.type}
          required={field.required}
        />
      ))}
      <TagField
        key={profile.skills.join("|")}
        label="Skills / technologies (comma separated)"
        values={profile.skills}
        onChange={(value) => onChange("skills", value)}
      />
      {isOwner && (
        <label className="editor-field field-wide">
          Project presentation
          <select
            value={projectLayout ?? "editorial"}
            onChange={(event) =>
              onProjectLayoutChange(
                event.target.value === "grid" ? "grid" : "editorial",
              )
            }
          >
            <option value="editorial">
              Editorial feature + two-column work
            </option>
            <option value="grid">Balanced project grid</option>
          </select>
        </label>
      )}
      <div className="editor-translation field-wide">
        <span className="small-label">VIETNAMESE PROFILE</span>
        <div className="editor-fields">
          <Field
            label="Role"
            value={profile.translations?.vi?.role ?? ""}
            onChange={(value) => onTranslationChange("role", value)}
          />
          <Field
            label="Headline"
            value={profile.translations?.vi?.headline ?? ""}
            onChange={(value) => onTranslationChange("headline", value)}
          />
          <Field
            label="Introduction"
            value={profile.translations?.vi?.intro ?? ""}
            multiline
            onChange={(value) => onTranslationChange("intro", value)}
          />
          <Field
            label="About"
            value={profile.translations?.vi?.about ?? ""}
            multiline
            onChange={(value) => onTranslationChange("about", value)}
          />
          <Field
            label="Contact heading"
            value={profile.translations?.vi?.contactHeading ?? ""}
            onChange={(value) => onTranslationChange("contactHeading", value)}
          />
          <Field
            label="Contact text"
            value={profile.translations?.vi?.contactText ?? ""}
            multiline
            onChange={(value) => onTranslationChange("contactText", value)}
          />
        </div>
      </div>
    </div>
  );
}
