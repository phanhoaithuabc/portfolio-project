import { useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, LoaderCircle, LockKeyhole } from "lucide-react";

import { api, type AdminSession } from "../lib/api";

export function Login({
  session,
  onLogin,
}: {
  session: AdminSession;
  onLogin: (session: AdminSession) => Promise<void>;
}) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      await onLogin(
        await api.login(
          String(form.get("username")),
          String(form.get("password")),
          session.csrf,
        ),
      );
    } catch (problem) {
      setError(
        problem instanceof Error ? problem.message : "Unable to sign in.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <main className="login-page">
      <a className="login-back" href="/">
        <ArrowLeft size={16} /> Back to portfolio
      </a>
      <div className="login-box">
        <span className="login-icon">
          <LockKeyhole size={24} />
        </span>
        <span className="section-index">PORTFOLIO STUDIO</span>
        <h1>
          A little space
          <br />
          for your next big thing<span className="accent">.</span>
        </h1>
        <p>Welcome back.</p>
        <form onSubmit={submit}>
          <label>
            Username
            <input
              name="username"
              autoComplete="username"
              required
              disabled={pending}
            />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              maxLength={72}
              disabled={pending}
            />
          </label>
          {session.configured === false && (
            <div className="admin-error">Admin sign-in is not configured.</div>
          )}
          {error && (
            <div className="admin-error" role="alert">
              {error}
            </div>
          )}
          <button
            className="button primary"
            disabled={pending || session.configured === false}
          >
            {pending ? <LoaderCircle size={17} className="spin" /> : null}
            {pending ? "Signing in..." : "Sign in"}
            <ArrowRight size={17} />
          </button>
        </form>
        <span className="login-security">
          <LockKeyhole size={12} /> Private workspace
        </span>
      </div>
    </main>
  );
}
