"use client";

import type { DisplayError } from "../../lib/api-client/errors";
import { useT } from "../../lib/i18n";

export interface FeedbackStateProps {
  readonly title: string;
  readonly message?: string;
  readonly tone?: "neutral" | "loading" | "forbidden" | "error";
  readonly error?: DisplayError;
  readonly action?: React.ReactNode;
}

export function FeedbackState({
  title,
  message,
  tone = "neutral",
  error,
  action
}: FeedbackStateProps) {
  const t = useT();
  return (
    <section className="surface feedback-state" data-tone={tone} role={tone === "error" ? "alert" : undefined}>
      {tone === "loading" ? <span className="spinner" aria-label={t("加载中", "Loading")} /> : null}
      <h2 className="feedback-state__title">{title}</h2>
      {message ? <p className="feedback-state__message">{message}</p> : null}
      {error ? (
        <pre className="feedback-state__details">
          {error.code ? `${error.code}: ` : ""}
          {error.message}
          {error.requestId ? `\nrequestId: ${error.requestId}` : ""}
        </pre>
      ) : null}
      {action ? <div className="toolbar">{action}</div> : null}
    </section>
  );
}
