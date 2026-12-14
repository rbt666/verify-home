"use client";

import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";

import { ChecklistItemResultStatus } from "@verify-home/shared";

import { ErrorState } from "../../../components/feedback/error-state";
import { LoadingState } from "../../../components/feedback/loading-state";
import { PageHeader } from "../../../components/layout/page-header";
import { getApiBaseUrl, type ApiClient } from "../../../lib/api-client/client";
import {
  checklistFeedbackPath,
  deleteChecklistScreenshot,
  submitChecklist,
  updateChecklistResult,
  uploadChecklistScreenshot
} from "../api";
import { isApiError } from "../../../lib/api-client/errors";
import { useChecklist } from "../hooks/use-checklist";
import type {
  ChecklistDetail,
  ChecklistItem,
  ChecklistResult,
  ChecklistScreenshot,
  UpdateChecklistResultInput
} from "../types";
import { ChecklistItemCard } from "./checklist-item-card";
import styles from "./checklist.module.css";
import { useT } from "../../../lib/i18n";
import { currentLocale, translate } from "../../../lib/locale";

export function ChecklistPage({
  projectSlug,
  slug,
  client: providedClient,
  handedBackNote,
  renderError
}: {
  readonly projectSlug: string;
  readonly slug: string;
  readonly client?: ApiClient;
  /** Shown after handing back instead of the feedback URL; null shows nothing. */
  readonly handedBackNote?: ReactNode;
  readonly renderError?: (error: unknown) => ReactNode;
}) {
  const t = useT();
  const { client, state, reload, updateData } = useChecklist(
    projectSlug,
    slug,
    providedClient
  );

  if (state.status === "loading") {
    return <LoadingState message={t("正在加载验收单", "Loading checklist")} />;
  }
  if (state.status === "error") {
    if (renderError !== undefined) {
      return renderError(state.error);
    }
    return <ErrorState title={t("验收单加载失败", "Could not load the checklist")} error={state.error} />;
  }

  return (
    <LoadedChecklistPage
      projectSlug={projectSlug}
      detail={state.data}
      client={client}
      reload={reload}
      updateData={updateData}
      handedBackNote={handedBackNote}
    />
  );
}

function LoadedChecklistPage({
  projectSlug,
  detail,
  client,
  reload,
  updateData,
  handedBackNote
}: {
  readonly projectSlug: string;
  readonly detail: ChecklistDetail;
  readonly client: ApiClient;
  readonly reload: () => Promise<ChecklistDetail>;
  readonly updateData: (updater: (current: ChecklistDetail) => ChecklistDetail) => void;
  readonly handedBackNote: ReactNode;
}) {
  const t = useT();
  const [handoffState, setHandoffState] = useState<"idle" | "submitting" | "ready" | "conflict" | "error">(
    detail.submittedAt ? "ready" : "idle"
  );
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const items = useMemo(
    () => detail.groups.flatMap((group) => group.items),
    [detail.groups]
  );
  const flushItems = useRef(new Map<string, () => Promise<boolean>>());
  const registerFlush = useCallback(
    (itemId: string, flush: (() => Promise<boolean>) | undefined) => {
      if (flush === undefined) {
        flushItems.current.delete(itemId);
      } else {
        flushItems.current.set(itemId, flush);
      }
    },
    []
  );
  const counts = countStatuses(items);
  const feedbackPath = checklistFeedbackPath(projectSlug, detail.slug);
  const feedbackUrl = `${getApiBaseUrl().replace(/\/+$/u, "")}${feedbackPath}`;

  async function saveResult(
    itemId: string,
    input: UpdateChecklistResultInput
  ): Promise<ChecklistResult> {
    const result = await updateChecklistResult(client, itemId, input);
    updateData((current) => replaceItem(current, itemId, (item) => ({ ...item, result })));
    setHandoffState((state) => state === "submitting" ? state : "idle");
    return result;
  }

  async function upload(itemId: string, file: File): Promise<ChecklistScreenshot> {
    const screenshot = await uploadChecklistScreenshot(client, itemId, file);
    updateData((current) =>
      replaceItem(current, itemId, (item) => ({
        ...item,
        screenshots: [...item.screenshots, screenshot]
      }))
    );
    setHandoffState((state) => state === "submitting" ? state : "idle");
    return screenshot;
  }

  async function removeScreenshot(itemId: string, assetId: string): Promise<void> {
    await deleteChecklistScreenshot(client, assetId);
    updateData((current) =>
      replaceItem(current, itemId, (item) => ({
        ...item,
        screenshots: item.screenshots.filter((screenshot) => screenshot.id !== assetId)
      }))
    );
    setHandoffState((state) => state === "submitting" ? state : "idle");
  }

  async function refreshAfterConflict(): Promise<void> {
    await reload();
    setHandoffState((state) => state === "submitting" ? state : "idle");
  }

  async function handoff(): Promise<void> {
    setHandoffState("submitting");
    try {
      // Flush debounced notes and wait for every item and screenshot mutation.
      const saved = await Promise.all([...flushItems.current.values()].map((flush) => flush()));
      if (saved.includes(false)) {
        setHandoffState("error");
        return;
      }
      const response = await submitChecklist(client, projectSlug, detail.slug, detail.roundId);
      updateData((current) => ({ ...current, submittedAt: response.submittedAt }));
      setHandoffState("ready");
    } catch (error) {
      if (isApiError(error) && error.status === 409) {
        await reload().catch(() => undefined);
        setHandoffState("conflict");
        return;
      }
      setHandoffState("error");
    }
  }

  async function copyResults(): Promise<void> {
    try {
      await navigator.clipboard.writeText(toMarkdown(detail));
      setCopyState("copied");
      setTimeout(() => setCopyState("idle"), 1500);
    } catch {
      setCopyState("failed");
    }
  }

  return (
    <main className={styles.page}>
      <PageHeader
        eyebrow={detail.eyebrow ?? t("人工验收单", "Checklist")}
        title={detail.title}
        {...(detail.lede !== undefined ? { description: detail.lede } : {})}
        actions={
          detail.submittedAt ? (
            <span className={styles.submitted}>{t("已交接", "Handed back")} · {formatTime(detail.submittedAt)}</span>
          ) : (
            <span className={styles.draft}>{t("尚未交接", "Not handed back")}</span>
          )
        }
      />

      <section className={styles.summary} aria-label={t("验收进度", "Progress")}>
        <div><strong>{items.length}</strong><span>{t("检查项", "Items")}</span></div>
        <div><strong>{counts.passed}</strong><span>{t("通过", "Passed")}</span></div>
        <div><strong>{counts.failed}</strong><span>{t("未通过", "Failed")}</span></div>
        <div><strong>{counts.skipped}</strong><span>{t("跳过", "Skipped")}</span></div>
        <div><strong>{counts.pending}</strong><span>{t("待检查", "To check")}</span></div>
      </section>

      {detail.banner ? <JsonMessage value={detail.banner} /> : null}

      <div className={styles.groups}>
        {detail.groups.map((group) => (
          <section key={group.id} className={`${styles.group} ${styles[`risk_${group.risk ?? "calm"}`]}`}>
            <header className={styles.groupHeader}>
              <div>
                <p>{riskLabel(group.risk)}</p>
                <h2>{group.title}</h2>
              </div>
              {group.whenLabel ? <span>{group.whenLabel}</span> : null}
            </header>
            {group.note ? <p className={styles.groupNote}>{group.note}</p> : null}
            <div className={styles.itemList}>
              {group.items.map((item) => (
                <ChecklistItemCard
                  key={item.id}
                  item={item}
                  compact={group.layout === "compact"}
                  onSave={saveResult}
                  onConflict={refreshAfterConflict}
                  onRegisterFlush={registerFlush}
                  locked={handoffState === "submitting"}
                  onUpload={upload}
                  onDeleteScreenshot={removeScreenshot}
                />
              ))}
            </div>
          </section>
        ))}
      </div>

      {detail.footer ? <JsonMessage value={detail.footer} /> : null}

      <footer className={styles.handoff}>
        <div>
          {detail.submittedAt ? (
            <>
              <strong>{t("已交给 agent", "Handed back to the agent")}</strong>
              <span>{t("再改任何结果，都要重新交接一次。", "If you change anything, hand it back again.")}</span>
            </>
          ) : (
            <>
              <strong>{counts.pending === 0 ? t("本轮已全部标记", "Everything is marked") : t(`还有 ${counts.pending} 项未标记`, `${counts.pending} left to check`)}</strong>
              <span>{t("提交后 agent 才会把这一轮结果视为可处理反馈。", "The agent acts on the results only after you hand them back.")}</span>
            </>
          )}
        </div>
        <div className={styles.handoffActions}>
          <button type="button" className="button" onClick={() => void copyResults()}>
            {copyState === "copied" ? t("已复制", "Copied") : copyState === "failed" ? t("复制失败", "Copy failed") : t("复制结果", "Copy results")}
          </button>
          <button
            type="button"
            className="button button--primary"
            disabled={handoffState === "submitting"}
            onClick={() => void handoff()}
          >
            {handoffState === "submitting" ? t("正在交接…", "Handing back…") : detail.submittedAt ? t("再次交接", "Hand back again") : t("交给 agent", "Hand back to agent")}
          </button>
        </div>
        {handoffState === "ready" && handedBackNote !== null ? (
          <p className={styles.feedbackAddress}>
            {handedBackNote ?? <>{t("Feedback 地址：", "Feedback URL: ")}<code>{feedbackUrl}</code></>}
          </p>
        ) : null}
        {handoffState === "conflict" ? <p className={styles.errorText}>{t("验收单刚刚更新，已显示最新内容。请看一下再交接。", "The checklist just changed and now shows the latest version. Check it, then hand back again.")}</p> : null}
        {handoffState === "error" ? <p className={styles.errorText}>{t("未交接。请检查保存和截图是否成功，再重试。", "Not handed back. Check for unsaved changes or failed uploads and retry.")}</p> : null}
      </footer>
    </main>
  );
}

function replaceItem(
  detail: ChecklistDetail,
  itemId: string,
  updater: (item: ChecklistItem) => ChecklistItem
): ChecklistDetail {
  const { submittedAt: _submittedAt, ...unsubmitted } = detail;
  return {
    ...unsubmitted,
    groups: detail.groups.map((group) => ({
      ...group,
      items: group.items.map((item) => (item.id === itemId ? updater(item) : item))
    }))
  };
}

function countStatuses(items: readonly ChecklistItem[]) {
  return items.reduce(
    (counts, item) => ({ ...counts, [item.result.status]: counts[item.result.status] + 1 }),
    { pending: 0, passed: 0, failed: 0, skipped: 0 }
  );
}

function riskLabel(risk: string | undefined): string {
  if (risk === "crit") return translate("高风险 · 错了会花钱或丢数据", "High risk · could cost money or lose data");
  if (risk === "warn") return translate("边界风险 · 可能误伤", "Medium risk · could break something nearby");
  return translate("体验检查 · 观感与可用性", "Experience · look and usability");
}

function JsonMessage({ value }: { readonly value: Record<string, unknown> }) {
  const title = typeof value.title === "string" ? value.title : undefined;
  const text = typeof value.text === "string" ? value.text : undefined;
  if (!title && !text) return null;
  return (
    <aside className={styles.message}>
      {title ? <strong>{title}</strong> : null}
      {text ? <span>{text}</span> : null}
    </aside>
  );
}

function formatTime(value: string): string {
  return new Intl.DateTimeFormat(currentLocale() === "zh" ? "zh-CN" : "en-US", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function toMarkdown(detail: ChecklistDetail): string {
  const lines = [`# ${detail.title}`, ""];
  for (const group of detail.groups) {
    lines.push(`## ${group.title}`, "");
    for (const item of group.items) {
      const marker =
        item.result.status === ChecklistItemResultStatus.Passed
          ? "✅"
          : item.result.status === ChecklistItemResultStatus.Failed
            ? "❌"
            : item.result.status === ChecklistItemResultStatus.Skipped
              ? "⏭️"
              : "⬜";
      lines.push(`- ${marker} ${item.title}${item.result.note ? ` — ${item.result.note}` : ""}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}
