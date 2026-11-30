import { Activity, History, Inbox } from "lucide-react";
import type {
  PortfolioContactRecord,
  PortfolioVersion,
} from "@portfolio/contracts";

import { type PortfolioAnalyticsRow } from "../lib/api";

export function AnalyticsPanel({
  analytics,
  onRefresh,
}: {
  analytics: PortfolioAnalyticsRow[];
  onRefresh: () => Promise<void>;
}) {
  return (
    <main className="studio-content studio-panel analytics-panel">
      <div className="editor-section-heading">
        <div>
          <span className="section-index">AGGREGATE SITE ACTIVITY</span>
          <h1>Analytics</h1>
        </div>
        <button
          type="button"
          className="button secondary"
          onClick={() => void onRefresh()}
        >
          <Activity size={15} /> Refresh
        </button>
      </div>
      <p className="analytics-privacy">
        Privacy-first totals only. No cookies, IP addresses, visitor IDs, user
        agents, or full referrer URLs are stored. Events are retained for 400
        days.
      </p>
      <div className="analytics-summary">
        {(["view", "outbound", "contact"] as const).map((event) => (
          <article key={event}>
            <span>
              {event === "view"
                ? "Page views"
                : event === "outbound"
                  ? "Outbound clicks"
                  : "Contact submissions"}
            </span>
            <strong>
              {analytics
                .filter((row) => row.event === event)
                .reduce((sum, row) => sum + row.count, 0)
                .toLocaleString()}
            </strong>
          </article>
        ))}
      </div>
      <div className="analytics-table-wrap">
        <table className="analytics-table">
          <thead>
            <tr>
              <th>Date (UTC)</th>
              <th>Page</th>
              <th>Event</th>
              <th>Referrer host</th>
              <th>Count</th>
            </tr>
          </thead>
          <tbody>
            {analytics.map((row, index) => (
              <tr
                key={`${row.day}-${row.page}-${row.event}-${row.referrerHost}-${index}`}
              >
                <td>{row.day}</td>
                <td>{row.page}</td>
                <td>{row.event}</td>
                <td>{row.referrerHost || "Direct / unknown"}</td>
                <td>{row.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!analytics.length && <p>No activity recorded yet.</p>}
      </div>
    </main>
  );
}
export function HistoryPanel({
  versions,
  pending,
  onRestore,
}: {
  versions: PortfolioVersion[];
  pending: boolean;
  onRestore: (revision: number) => Promise<void>;
}) {
  return (
    <main className="studio-content studio-panel">
      <div className="editor-section-heading">
        <div>
          <span className="section-index">CONTENT SNAPSHOTS</span>
          <h1>Version history</h1>
        </div>
      </div>
      <p className="studio-help">
        Every successful save keeps a snapshot. Restoring creates a new revision
        and keeps the current content in history.
      </p>
      <div className="history-list">
        {versions.map((version) => (
          <article className="history-row" key={version.revision}>
            <div>
              <strong>Revision {version.revision}</strong>
              <small>{new Date(version.createdAt).toLocaleString()}</small>
            </div>
            <button
              className="button secondary"
              disabled={pending}
              onClick={() => void onRestore(version.revision)}
            >
              Restore
            </button>
          </article>
        ))}
      </div>
      {!versions.length && (
        <div className="editor-empty">
          <History size={34} />
          <p>No saved versions yet.</p>
        </div>
      )}
    </main>
  );
}
export function InboxPanel({
  contacts,
  onUpdateContact,
}: {
  contacts: PortfolioContactRecord[];
  onUpdateContact: (record: PortfolioContactRecord) => Promise<void>;
}) {
  return (
    <main className="studio-content studio-panel">
      <div className="editor-section-heading">
        <div>
          <span className="section-index">CONTACT SUBMISSIONS</span>
          <h1>Inbox</h1>
        </div>
      </div>
      <div className="contact-inbox">
        {contacts.map((message) => (
          <article className="contact-message" key={message.id}>
            <div className="contact-message-header">
              <div>
                <strong>{message.name}</strong>
                <a href={`mailto:${message.email}`}>{message.email}</a>
              </div>
              <span className={`contact-status ${message.status}`}>
                {message.status}
              </span>
            </div>
            <small>{new Date(message.createdAt).toLocaleString()}</small>
            {message.subject && <h2>{message.subject}</h2>}
            <p>{message.message}</p>
            {message.status !== "archived" && (
              <button
                className="button secondary"
                onClick={() => void onUpdateContact(message)}
              >
                {message.status === "new" ? "Mark read" : "Archive"}
              </button>
            )}
          </article>
        ))}
      </div>
      {!contacts.length && (
        <div className="editor-empty">
          <Inbox size={34} />
          <p>No messages yet.</p>
        </div>
      )}
    </main>
  );
}
