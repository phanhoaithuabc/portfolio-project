import { useState, type FormEvent } from "react";
import { ArrowUpRight } from "lucide-react";
import { api } from "../lib/api";
export function ContactForm({ locale }: { locale: "en" | "vi" }) {
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    setPending(true);
    setError("");
    setStatus("");
    try {
      await api.contact({
        name: String(values.get("name") ?? ""),
        email: String(values.get("email") ?? ""),
        subject: String(values.get("subject") ?? ""),
        message: String(values.get("message") ?? ""),
        website: String(values.get("website") ?? ""),
      });
      void api.track({
        page: "/",
        event: "contact",
        referrerHost: (() => {
          try {
            return document.referrer
              ? new URL(document.referrer).hostname.toLowerCase()
              : "";
          } catch {
            return "";
          }
        })(),
      });
      form.reset();
      setStatus(locale === "vi" ? "Đã gửi lời nhắn." : "Message sent.");
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : locale === "vi"
            ? "Không thể gửi lời nhắn. Vui lòng thử lại."
            : "Unable to send your message. Please try again.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <form className="contact-form" onSubmit={submit}>
      <label>
        {locale === "vi" ? "Tên" : "Name"}
        <input name="name" autoComplete="name" required maxLength={100} />
      </label>
      <label>
        {locale === "vi" ? "Email" : "Email"}
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
        />
      </label>
      <label>
        {locale === "vi" ? "Chủ đề (không bắt buộc)" : "Subject (optional)"}
        <input name="subject" maxLength={160} />
      </label>
      <label>
        {locale === "vi" ? "Lời nhắn" : "Message"}
        <textarea
          name="message"
          required
          minLength={10}
          maxLength={5000}
          rows={4}
        />
      </label>
      <label className="contact-honeypot" aria-hidden="true">
        Website
        <input name="website" tabIndex={-1} autoComplete="off" />
      </label>
      <button className="button primary" disabled={pending}>
        {pending
          ? locale === "vi"
            ? "Đang gửi..."
            : "Sending..."
          : locale === "vi"
            ? "Gửi lời nhắn"
            : "Send message"}
        <ArrowUpRight size={17} />
      </button>
      {status && (
        <span className="contact-form-status" role="status">
          {status}
        </span>
      )}
      {error && (
        <span className="contact-form-error" role="alert">
          {error}
        </span>
      )}
    </form>
  );
}
