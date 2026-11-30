import { type ChangeEvent } from "react";
import { Image, Trash2, Upload } from "lucide-react";

import { type PortfolioMediaFile } from "../lib/api";

export function MediaPanel({
  media,
  busy,
  isOwner,
  hasSelectedProject,
  onUpload,
  onUse,
  onDelete,
}: {
  media: PortfolioMediaFile[];
  busy: boolean;
  isOwner: boolean;
  hasSelectedProject: boolean;
  onUpload: (event: ChangeEvent<HTMLInputElement>) => Promise<void>;
  onUse: (url: string, field: "heroImage" | "ogImage" | "coverImage") => void;
  onDelete: (file: PortfolioMediaFile) => Promise<void>;
}) {
  return (
    <main className="studio-content studio-panel">
      <div className="editor-section-heading">
        <div>
          <span className="section-index">ASSET LIBRARY</span>
          <h1>Media</h1>
        </div>
        <label className="button primary media-upload">
          <Upload size={16} /> {busy ? "Uploading..." : "Upload image"}
          <input
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp"
            disabled={busy}
            onChange={(event) => void onUpload(event)}
          />
        </label>
      </div>
      <p className="studio-help">
        PNG, JPEG, GIF, or WebP up to 8 MiB. Images are stored with random
        filenames and are not executable.
      </p>
      <div className="media-grid">
        {media.map((file) => (
          <article className="media-card" key={file.id}>
            <img src={file.url} alt="Uploaded portfolio asset" />
            <small>
              {file.type} · {(file.size / 1024).toFixed(0)} KB
            </small>
            <code>{file.url}</code>
            <div className="media-actions">
              <button
                className="button secondary"
                onClick={() => onUse(file.url, "heroImage")}
              >
                Use for hero
              </button>
              <button
                className="button secondary"
                onClick={() => onUse(file.url, "ogImage")}
              >
                Use for sharing
              </button>
              {hasSelectedProject && (
                <button
                  className="button secondary"
                  onClick={() => onUse(file.url, "coverImage")}
                >
                  Use for project
                </button>
              )}
              {isOwner && (
                <button
                  className="icon-button"
                  title="Delete image"
                  aria-label="Delete image"
                  onClick={() => void onDelete(file)}
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
      {!media.length && (
        <div className="editor-empty">
          <Image size={34} />
          <p>No uploaded images yet.</p>
        </div>
      )}
    </main>
  );
}
