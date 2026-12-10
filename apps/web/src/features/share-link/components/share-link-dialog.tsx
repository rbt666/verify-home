"use client";

import { useState } from "react";

import { ErrorState } from "../../../components/feedback/error-state";
import type { ApiClient } from "../../../lib/api-client/client";
import { formatDateTime } from "../../../lib/date";
import { useCreateShareLink } from "../hooks/use-create-share-link";
import { shareLinkDurationOptions, type ShareLinkDurationHours } from "../types";
import { useT } from "../../../lib/i18n";

export function ShareLinkDialog({
  runId,
  client,
  onClose
}: {
  readonly runId: string;
  readonly client?: ApiClient | undefined;
  readonly onClose: () => void;
}) {
  const t = useT();
  const [duration, setDuration] = useState<ShareLinkDurationHours>(72);
  const [copied, setCopied] = useState(false);
  const mutation = useCreateShareLink(runId, { client });
  const createdUrl = mutation.state.status === "success" ? mutation.state.data.url : undefined;

  async function createLink(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await mutation.create(duration);
    } catch {
      // The mutation state renders the structured error.
    }
  }

  async function copyLink() {
    if (!createdUrl || !navigator.clipboard) {
      return;
    }
    await navigator.clipboard.writeText(createdUrl);
    setCopied(true);
  }

  return (
    <section className="surface panel stack" role="dialog" aria-modal="false" aria-label={t("创建分享链接", "Create a share link")}>
      <div className="page-header">
        <div>
          <h2 className="run-list__title">{t("创建分享链接", "Create a share link")}</h2>
          <p className="muted">{t("分享链接只允许只读查看预览，不允许提交验收。", "People with the link can view this run but cannot review it.")}</p>
        </div>
        <button className="button" type="button" onClick={onClose}>
          {t("关闭", "Close")}
        </button>
      </div>
      <form className="toolbar" onSubmit={createLink}>
        <label className="toolbar">
          <span className="muted">{t("有效期", "Valid for")}</span>
          <select
            className="button"
            value={duration}
            onChange={(event) => setDuration(Number(event.target.value) as ShareLinkDurationHours)}
          >
            {shareLinkDurationOptions.map((hours) => (
              <option key={hours} value={hours}>
                {t(`${hours} 小时`, `${hours} hours`)}
              </option>
            ))}
          </select>
        </label>
        <button className="button button--primary" type="submit" disabled={mutation.isCreating}>
          {mutation.isCreating ? t("创建中", "Creating") : t("创建链接", "Create link")}
        </button>
      </form>
      {mutation.state.status === "error" ? <ErrorState error={mutation.state.error} /> : null}
      {mutation.state.status === "success" ? (
        <div className="stack">
          <code className="feedback-state__details">{mutation.state.data.url}</code>
          {mutation.state.data.expiresAt ? (
            <p className="muted">{t("过期时间：", "Expires: ")}{formatDateTime(mutation.state.data.expiresAt)}</p>
          ) : null}
          <button className="button" type="button" onClick={copyLink}>
            {copied ? t("已复制", "Copied") : t("复制链接", "Copy link")}
          </button>
        </div>
      ) : null}
    </section>
  );
}
