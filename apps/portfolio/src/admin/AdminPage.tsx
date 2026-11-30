import { Login } from "./Login";
import { ProfileEditor } from "./ProfileEditor";
import { ProjectEditor } from "./ProjectEditor";
import { PagesPanel } from "./PagesPanel";
import { MediaPanel } from "./MediaPanel";
import { AnalyticsPanel, HistoryPanel, InboxPanel } from "./OwnerPanels";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Activity,
  Check,
  Code2,
  Download,
  Eye,
  FolderKanban,
  History,
  Image,
  Inbox,
  LoaderCircle,
  LogOut,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  UserRound,
} from "lucide-react";
import type {
  PortfolioContactRecord,
  PortfolioContent,
  PortfolioProfile,
  PortfolioPage,
  PortfolioProject,
  PortfolioVersion,
} from "@portfolio/contracts";
import {
  isPortfolioMediaReferenced,
  portfolioProjectSchema,
} from "@portfolio/contracts";
import {
  api,
  ApiError,
  type AdminSession,
  type PortfolioMediaFile,
  type PortfolioAnalyticsRow,
} from "../lib/api";

import { Modal } from "../components/Modal";
import "./admin.css";

export default function AdminPage() {
  const [session, setSession] = useState<AdminSession | null>(null);
  const [draft, setDraft] = useState<PortfolioContent | null>(null);
  const [baseline, setBaseline] = useState<PortfolioContent | null>(null);
  const [tab, setTab] = useState<
    | "profile"
    | "projects"
    | "pages"
    | "media"
    | "history"
    | "inbox"
    | "analytics"
  >("profile");
  const [selectedId, setSelectedId] = useState("");
  const [selectedPageId, setSelectedPageId] = useState("");
  const [projectPassword, setProjectPassword] = useState("");
  const [projectPasswordExists, setProjectPasswordExists] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [versions, setVersions] = useState<PortfolioVersion[]>([]);
  const [contacts, setContacts] = useState<PortfolioContactRecord[]>([]);
  const [media, setMedia] = useState<PortfolioMediaFile[]>([]);
  const [analytics, setAnalytics] = useState<PortfolioAnalyticsRow[]>([]);
  const [mediaBusy, setMediaBusy] = useState(false);
  const dirty = Boolean(
    draft && baseline && JSON.stringify(draft) !== JSON.stringify(baseline),
  );
  const isOwner = session?.role === "owner";
  const selectedProjectVisibility = draft?.projects.find(
    (item) => item.id === selectedId,
  )?.visibility;
  useEffect(() => {
    let active = true;
    setProjectPassword("");
    if (!session?.authenticated || selectedProjectVisibility !== "password") {
      setProjectPasswordExists(false);
      return () => {
        active = false;
      };
    }
    void api
      .projectPasswordStatus(selectedId)
      .then((result) => {
        if (active) setProjectPasswordExists(result.configured);
      })
      .catch((problem) => {
        if (active) {
          setProjectPasswordExists(false);
          setError(
            problem instanceof Error
              ? problem.message
              : "Unable to check the project password.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [selectedId, selectedProjectVisibility, session?.authenticated]);
  async function loadOwnerTools() {
    const [nextVersions, nextContacts, nextMedia, nextAnalytics] =
      await Promise.all([
        api.history(),
        api.contacts(),
        api.media(),
        api.analytics(),
      ]);
    setVersions(nextVersions);
    setContacts(nextContacts);
    setMedia(nextMedia);
    setAnalytics(nextAnalytics);
  }
  async function refreshOwnerTools() {
    setError("");
    try {
      await loadOwnerTools();
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : "Unable to refresh studio tools.",
      );
    }
  }
  useEffect(() => {
    document.title = "Portfolio Studio | Phan Hoai Thu";
    let active = true;
    api
      .session()
      .then(async (current) => {
        if (!active) return;
        setSession(current);
        if (current.authenticated) {
          setTab(current.role === "owner" ? "profile" : "projects");
          const content = await api.content();
          if (active) {
            setDraft(content);
            setBaseline(content);
            setSelectedId(
              content.projects.find(
                (project) => current.role === "owner" || !project.published,
              )?.id ?? "",
            );
            if (current.role === "owner") await loadOwnerTools();
          }
        }
      })
      .catch((problem) => {
        if (active)
          setError(
            problem instanceof Error ? problem.message : "Studio unavailable.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);
  async function loggedIn(current: AdminSession) {
    const content = await api.content();
    setSession(current);
    setTab(current.role === "owner" ? "profile" : "projects");
    setDraft(content);
    setBaseline(content);
    setSelectedId(
      content.projects.find(
        (project) => current.role === "owner" || !project.published,
      )?.id ?? "",
    );
    setError("");
    if (current.role === "owner") await loadOwnerTools();
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft || !session || pending) return;
    setPending(true);
    setError("");
    setNotice("");
    try {
      const saved = await api.save(draft, session.csrf);
      setDraft(saved);
      setBaseline(saved);
      if (session.role === "owner") await loadOwnerTools();
      setNotice("Changes saved");
    } catch (problem) {
      if (problem instanceof ApiError && problem.status === 401)
        setSession({ ...session, authenticated: false });
      setError(problem instanceof Error ? problem.message : "Unable to save.");
    } finally {
      setPending(false);
    }
  }
  async function logout() {
    if (
      !session ||
      (dirty && !window.confirm("Discard unsaved changes and sign out?"))
    )
      return;
    try {
      await api.logout(session.csrf);
      setDraft(null);
      setBaseline(null);
      setSession(await api.session());
    } catch (problem) {
      setError(
        problem instanceof Error ? problem.message : "Unable to sign out.",
      );
    }
  }
  function updateProfile<Key extends keyof PortfolioProfile>(
    key: Key,
    value: PortfolioProfile[Key],
  ) {
    setNotice("");
    setDraft((current) =>
      current
        ? { ...current, profile: { ...current.profile, [key]: value } }
        : current,
    );
  }
  function updateProfileTranslation<
    Key extends keyof NonNullable<PortfolioProfile["translations"]>["vi"],
  >(key: Key, value: NonNullable<PortfolioProfile["translations"]>["vi"][Key]) {
    setDraft((current) =>
      current
        ? {
            ...current,
            profile: {
              ...current.profile,
              translations: {
                ...current.profile.translations,
                vi: { ...current.profile.translations?.vi, [key]: value },
              },
            },
          }
        : current,
    );
  }
  function updateProject<Key extends keyof PortfolioProject>(
    key: Key,
    value: PortfolioProject[Key],
  ) {
    setNotice("");
    setDraft((current) =>
      current
        ? {
            ...current,
            projects: current.projects.map((project) =>
              project.id === selectedId
                ? { ...project, [key]: value }
                : project,
            ),
          }
        : current,
    );
  }
  function updateProjectTranslation<
    Key extends keyof NonNullable<PortfolioProject["translations"]>["vi"],
  >(key: Key, value: NonNullable<PortfolioProject["translations"]>["vi"][Key]) {
    setDraft((current) =>
      current
        ? {
            ...current,
            projects: current.projects.map((item) =>
              item.id === selectedId
                ? {
                    ...item,
                    translations: {
                      ...item.translations,
                      vi: { ...item.translations?.vi, [key]: value },
                    },
                  }
                : item,
            ),
          }
        : current,
    );
  }
  function addProject() {
    const id = crypto.randomUUID();
    const project: PortfolioProject = {
      id,
      slug: `new-project-${id.slice(0, 8)}`,
      title: "Untitled project",
      category: "Engineering",
      summary: "A short summary of this project.",
      description: "The project story, architecture, and decisions behind it.",
      coverImage: "",
      liveUrl: "",
      repositoryUrl: "",
      tags: [],
      year: String(new Date().getFullYear()),
      published: false,
      featured: false,
      sortOrder: draft?.projects.length ?? 0,
    };
    setDraft((current) =>
      current
        ? { ...current, projects: [...current.projects, project] }
        : current,
    );
    setSelectedId(id);
    setTab("projects");
    setNotice("");
  }
  async function importProject(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || !draft) return;
    try {
      const parsed = portfolioProjectSchema.parse(
        JSON.parse(await file.text()),
      );
      const base = parsed.slug.replace(/-import(?:-\d+)?$/g, "");
      let slug = `${base}-import`;
      let suffix = 2;
      while (draft.projects.some((item) => item.slug === slug))
        slug = `${base}-import-${suffix++}`;
      const project = {
        ...parsed,
        id: crypto.randomUUID(),
        slug,
        published: false,
        visibility: "public" as const,
        featured: false,
        sortOrder: draft.projects.length,
      };
      setDraft((current) =>
        current
          ? { ...current, projects: [...current.projects, project] }
          : current,
      );
      setSelectedId(project.id);
      setTab("projects");
      setNotice("Project imported as a draft. Review and save to keep it.");
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : "Unable to import this project JSON.",
      );
    }
  }
  function exportProject() {
    if (!project) return;
    const exported = { ...project, visibility: "public" };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(exported, null, 2)], {
        type: "application/json",
      }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${project.slug}.portfolio-project.json`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function addPage() {
    if (!isOwner) return;
    const id = crypto.randomUUID();
    const page: PortfolioPage = {
      id,
      slug: `new-page-${id.slice(0, 8)}`,
      title: "Untitled page",
      navLabel: "New page",
      summary: "",
      sections: [],
      published: false,
      sortOrder: draft?.pages?.length ?? 0,
    };
    setDraft((current) =>
      current
        ? { ...current, pages: [...(current.pages ?? []), page] }
        : current,
    );
    setSelectedPageId(id);
    setTab("pages");
    setNotice("");
  }
  function updatePage<Key extends keyof PortfolioPage>(
    key: Key,
    value: PortfolioPage[Key],
  ) {
    setDraft((current) =>
      current
        ? {
            ...current,
            pages: (current.pages ?? []).map((page) =>
              page.id === selectedPageId ? { ...page, [key]: value } : page,
            ),
          }
        : current,
    );
    setNotice("");
  }
  function updatePageTranslation<
    Key extends keyof NonNullable<PortfolioPage["translations"]>["vi"],
  >(key: Key, value: NonNullable<PortfolioPage["translations"]>["vi"][Key]) {
    setDraft((current) =>
      current
        ? {
            ...current,
            pages: (current.pages ?? []).map((page) =>
              page.id === selectedPageId
                ? {
                    ...page,
                    translations: {
                      ...page.translations,
                      vi: { ...page.translations?.vi, [key]: value },
                    },
                  }
                : page,
            ),
          }
        : current,
    );
  }

  function deletePage() {
    if (!page || !window.confirm(`Delete ${page.title}?`)) return;
    setDraft((current) =>
      current
        ? {
            ...current,
            pages: (current.pages ?? []).filter((item) => item.id !== page.id),
          }
        : current,
    );
    setSelectedPageId("");
    setNotice("");
  }
  async function saveProjectPassword() {
    if (!session || !project || !projectPassword.trim()) return;
    setPending(true);
    setError("");
    setNotice("");
    try {
      await api.setProjectPassword(project.id, projectPassword, session.csrf);
      setProjectPassword("");
      setProjectPasswordExists(true);
      setNotice("Project password updated");
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : "Unable to update project password.",
      );
    } finally {
      setPending(false);
    }
  }
  async function removeProjectPassword() {
    if (
      !session ||
      !project ||
      !window.confirm("Remove password protection from this project?")
    )
      return;
    setPending(true);
    setError("");
    try {
      await api.deleteProjectPassword(project.id, session.csrf);
      setProjectPasswordExists(false);
      updateProject("visibility", "public");
      setNotice("Project password removed");
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : "Unable to remove project password.",
      );
    } finally {
      setPending(false);
    }
  }
  async function restoreVersion(revision: number) {
    if (!session || !baseline) return;
    if (
      !window.confirm(
        `Restore revision ${revision}? Current content is kept in history.`,
      )
    )
      return;
    setPending(true);
    setError("");
    try {
      const restored = await api.restore(
        revision,
        baseline.revision,
        session.csrf,
      );
      setDraft(restored);
      setBaseline(restored);
      await loadOwnerTools();
      setNotice(`Restored revision ${revision}`);
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : "Unable to restore version.",
      );
    } finally {
      setPending(false);
    }
  }
  async function importContent(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || !session) return;
    setPending(true);
    setError("");
    try {
      const parsed = JSON.parse(await file.text()) as PortfolioContent;
      const imported = await api.importContent(parsed, session.csrf);
      setDraft(imported);
      setBaseline(imported);
      setSelectedId(imported.projects[0]?.id ?? "");
      await loadOwnerTools();
      setNotice("Content imported");
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : "Unable to import content.",
      );
    } finally {
      setPending(false);
    }
  }
  async function uploadMedia(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || !session) return;
    setMediaBusy(true);
    setError("");
    try {
      const uploaded = await api.uploadMedia(file, session.csrf);
      setMedia((current) => [uploaded, ...current]);
      setNotice("Image uploaded");
    } catch (problem) {
      setError(
        problem instanceof Error ? problem.message : "Unable to upload image.",
      );
    } finally {
      setMediaBusy(false);
    }
  }
  function useMedia(
    url: string,
    field: "heroImage" | "ogImage" | "coverImage",
  ) {
    if (
      media.some((item) => item.url === url) &&
      draft &&
      ((field === "heroImage" && draft.profile.heroImage === url) ||
        (field === "ogImage" && draft.profile.ogImage === url) ||
        (field === "coverImage" &&
          draft.projects.some(
            (item) => item.id === selectedId && item.coverImage === url,
          )))
    ) {
      setTab(field === "coverImage" ? "projects" : "profile");
      return;
    }
    if (field === "coverImage") updateProject("coverImage", url);
    else updateProfile(field, url);
    setTab(field === "coverImage" ? "projects" : "profile");
    setNotice("Image selected; save changes to publish it");
  }
  async function deleteMedia(file: PortfolioMediaFile) {
    if (!session || !window.confirm(`Delete ${file.id}?`)) return;
    if (draft && isPortfolioMediaReferenced(draft, file.url)) {
      setError(
        "This image is used by the current draft. Replace it before deleting.",
      );
      return;
    }
    try {
      await api.deleteMedia(file.id, session.csrf);
      setMedia((current) => current.filter((item) => item.id !== file.id));
      setNotice("Image deleted");
    } catch (problem) {
      setError(
        problem instanceof Error ? problem.message : "Unable to delete image.",
      );
    }
  }
  async function updateContact(record: PortfolioContactRecord) {
    if (!session) return;
    const status = record.status === "new" ? "read" : "archived";
    try {
      const updated = await api.updateContact(record.id, status, session.csrf);
      setContacts((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : "Unable to update message.",
      );
    }
  }
  if (loading)
    return (
      <div className="page-loading">
        <span className="loading-mark" />
        <span>Opening studio...</span>
      </div>
    );
  if (!session)
    return (
      <div className="page-loading">
        <h1>Studio unavailable.</h1>
        <p>{error}</p>
        <button
          className="button primary"
          onClick={() => {
            setLoading(true);
            setError("");
            setAttempt((value) => value + 1);
          }}
        >
          Try again <ArrowRight size={17} />
        </button>
        <a href="/">Back to portfolio</a>
      </div>
    );
  if (!session.authenticated)
    return <Login session={session} onLogin={loggedIn} />;
  if (!draft) return <div className="page-loading">Loading content...</div>;
  const project = draft.projects.find((item) => item.id === selectedId);
  const page = (draft.pages ?? []).find((item) => item.id === selectedPageId);

  return (
    <div className="studio">
      <header className="studio-header">
        <div className="studio-brand">
          <Code2 size={23} />
          <span>
            Portfolio <strong>studio</strong>
          </span>
        </div>
        <div>
          <a
            className="studio-view"
            href="/"
            target="_blank"
            rel="noopener noreferrer"
          >
            <Eye size={16} /> View site <ArrowUpRight size={14} />
          </a>
          {isOwner && (
            <div className="studio-transfer">
              <a className="text-button" href="/api/admin/export" download>
                <Download size={15} /> Export JSON
              </a>
              <label className="text-button import-content-button">
                <Upload size={15} /> Import JSON
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={(event) => void importContent(event)}
                />
              </label>
            </div>
          )}
          <button
            className="icon-button"
            title="Sign out"
            aria-label="Sign out"
            onClick={() => void logout()}
          >
            <LogOut size={18} />
          </button>
        </div>
      </header>
      <div className="studio-toolbar">
        <div className="studio-tabs">
          {isOwner && (
            <button
              className={tab === "profile" ? "active" : ""}
              onClick={() => setTab("profile")}
            >
              <UserRound size={17} /> Profile
            </button>
          )}
          {isOwner && (
            <button
              className={tab === "pages" ? "active" : ""}
              onClick={() => setTab("pages")}
            >
              <FolderKanban size={17} /> Pages
              <span>{draft.pages?.length ?? 0}</span>
            </button>
          )}
          <button
            className={tab === "projects" ? "active" : ""}
            onClick={() => setTab("projects")}
          >
            <FolderKanban size={17} /> Projects{" "}
            <span>{draft.projects.length}</span>
          </button>
          <button
            className={tab === "media" ? "active" : ""}
            onClick={() => setTab("media")}
          >
            <Image size={17} /> Media
          </button>
          {isOwner && (
            <>
              <button
                className={tab === "analytics" ? "active" : ""}
                onClick={() => setTab("analytics")}
              >
                <Activity size={17} /> Analytics
              </button>
              <button
                className={tab === "history" ? "active" : ""}
                onClick={() => setTab("history")}
              >
                <History size={17} /> History
              </button>
              <button
                className={tab === "inbox" ? "active" : ""}
                onClick={() => setTab("inbox")}
              >
                <Inbox size={17} /> Inbox
                <span>
                  {contacts.filter((item) => item.status === "new").length}
                </span>
              </button>
            </>
          )}
        </div>
        <div className="studio-save">
          <span
            className={`save-status ${dirty ? "unsaved" : ""}`}
            role="status"
          >
            {dirty ? (
              "Unsaved changes"
            ) : notice ? (
              <>
                <Check size={14} />
                {notice}
              </>
            ) : (
              `Revision ${draft.revision}`
            )}
          </span>
          <button
            className="icon-button"
            disabled={!dirty || pending}
            title="Discard changes"
            aria-label="Discard changes"
            onClick={() => {
              if (window.confirm("Discard unsaved changes?")) {
                setDraft(structuredClone(baseline));
                setNotice("");
              }
            }}
          >
            <RotateCcw size={17} />
          </button>
          <button
            className="button primary save-button"
            form="content-editor"
            type="submit"
            disabled={!dirty || pending}
          >
            {pending ? (
              <LoaderCircle size={16} className="spin" />
            ) : (
              <Save size={16} />
            )}
            {pending ? "Saving..." : "Save changes"}
          </button>
        </div>
      </div>
      {error && (
        <div className="studio-message admin-error" role="alert">
          {error}
          <button
            className="text-button"
            onClick={() => {
              if (
                !dirty ||
                window.confirm("Reload and discard unsaved changes?")
              ) {
                setLoading(true);
                setAttempt((value) => value + 1);
              }
            }}
          >
            Reload content <RotateCcw size={14} />
          </button>
        </div>
      )}
      {(tab === "profile" || tab === "projects") && (
        <main
          className={`studio-content ${tab === "projects" ? "project-editor-layout" : ""}`}
        >
          {tab === "projects" && (
            <aside className="project-sidebar">
              <div className="sidebar-heading">
                <span>YOUR PROJECTS</span>
                <button
                  className="icon-button"
                  title="New project"
                  aria-label="New project"
                  onClick={addProject}
                >
                  <Plus size={19} />
                </button>
              </div>
              <div className="admin-project-list">
                {draft.projects
                  .filter((item) => isOwner || !item.published)
                  .map((item) => (
                    <button
                      key={item.id}
                      className={selectedId === item.id ? "selected" : ""}
                      onClick={() => setSelectedId(item.id)}
                    >
                      {item.coverImage ? (
                        <img src={item.coverImage} alt="" />
                      ) : (
                        <span className="mini-cover">
                          <Image size={18} />
                        </span>
                      )}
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
                onClick={addProject}
              >
                <Plus size={16} /> New project
              </button>
              <label className="text-button project-import-button">
                <Upload size={15} /> Import project JSON
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={(event) => void importProject(event)}
                />
              </label>
              {project && (
                <button
                  type="button"
                  className="text-button project-export-button"
                  onClick={exportProject}
                >
                  <Download size={15} /> Export selected project
                </button>
              )}
            </aside>
          )}
          <form id="content-editor" className="content-editor" onSubmit={save}>
            <fieldset disabled={pending}>
              <div className="editor-section-heading">
                <div>
                  <span className="section-index">
                    {tab === "profile"
                      ? "THE PERSON BEHIND THE PROJECTS"
                      : "YOUR WORK, IN DETAIL"}
                  </span>
                  <h1>
                    {tab === "profile"
                      ? "Your profile"
                      : (project?.title ?? "Your next project")}
                  </h1>
                </div>
                {tab === "projects" && project && isOwner && (
                  <button
                    type="button"
                    className="icon-button delete-button"
                    title="Delete project"
                    aria-label="Delete project"
                    onClick={() => setDeleteId(project.id)}
                  >
                    <Trash2 size={18} />
                  </button>
                )}
              </div>
              {tab === "profile" ? (
                <ProfileEditor
                  profile={draft.profile}
                  projectLayout={draft.projectLayout}
                  isOwner={isOwner}
                  onChange={updateProfile}
                  onTranslationChange={updateProfileTranslation}
                  onProjectLayoutChange={(projectLayout) =>
                    setDraft((current) =>
                      current ? { ...current, projectLayout } : current,
                    )
                  }
                />
              ) : project ? (
                <ProjectEditor
                  project={project}
                  media={media}
                  pending={pending}
                  isOwner={isOwner}
                  onChange={updateProject}
                  onTranslationChange={updateProjectTranslation}
                  password={{
                    value: projectPassword,
                    configured: projectPasswordExists,
                    onChange: setProjectPassword,
                    onSave: saveProjectPassword,
                    onRemove: removeProjectPassword,
                  }}
                />
              ) : (
                <div className="editor-empty">
                  <FolderKanban size={38} />
                  <h2>Make room for the next one.</h2>
                  <button
                    type="button"
                    className="button primary"
                    onClick={addProject}
                  >
                    <Plus size={16} /> New project
                  </button>
                </div>
              )}
            </fieldset>
          </form>
        </main>
      )}
      {tab === "pages" && isOwner && (
        <PagesPanel
          pages={draft.pages ?? []}
          selectedPageId={selectedPageId}
          media={media}
          pending={pending}
          onSelectPage={setSelectedPageId}
          onAddPage={addPage}
          onDeletePage={deletePage}
          onSave={save}
          onChange={updatePage}
          onTranslationChange={updatePageTranslation}
        />
      )}
      {tab === "media" && (
        <MediaPanel
          media={media}
          busy={mediaBusy}
          isOwner={isOwner}
          hasSelectedProject={Boolean(project)}
          onUpload={uploadMedia}
          onUse={useMedia}
          onDelete={deleteMedia}
        />
      )}
      {tab === "analytics" && isOwner && (
        <AnalyticsPanel analytics={analytics} onRefresh={refreshOwnerTools} />
      )}
      {tab === "history" && isOwner && (
        <HistoryPanel
          versions={versions}
          pending={pending}
          onRestore={restoreVersion}
        />
      )}
      {tab === "inbox" && isOwner && (
        <InboxPanel contacts={contacts} onUpdateContact={updateContact} />
      )}
      {deleteId && (
        <Modal title="Delete project?" onClose={() => setDeleteId(null)}>
          <div className="delete-confirm">
            <p>
              {draft.projects.find((item) => item.id === deleteId)?.title} will
              be removed when your changes are saved.
            </p>
            <div>
              <button
                className="button secondary"
                onClick={() => setDeleteId(null)}
              >
                Cancel
              </button>
              <button
                className="button danger"
                onClick={() => {
                  setDraft((current) =>
                    current
                      ? {
                          ...current,
                          projects: current.projects.filter(
                            (item) => item.id !== deleteId,
                          ),
                        }
                      : current,
                  );
                  setSelectedId(
                    draft.projects.find((item) => item.id !== deleteId)?.id ??
                      "",
                  );
                  setDeleteId(null);
                }}
              >
                Delete project <Trash2 size={16} />
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
