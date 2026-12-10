"use client";

import { useMemo, useState } from "react";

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

export function ChecklistPage({
  projectSlug,
  slug,
  client: providedClient
}: {
  readonly projectSlug: string;
  readonly slug: string;
  readonly client?: ApiClient;
}) {
  const { client, state, reload, updateData } = useChecklist(
    projectSlug,
    slug,
    providedClient
  );

  if (state.status === "loading") {
    return <LoadingState message="正在加载验收单" />;
  }
  if (state.status === "error") {
    return <ErrorState title="验收单加载失败" error={state.error} />;
  }

  return (
    <LoadedChecklistPage
      projectSlug={projectSlug}
      detail={state.data}
      client={client}
      reload={reload}
      updateData={updateData}
    />
  );
}

function LoadedChecklistPage({
  projectSlug,
  detail,
  client,
  reload,
  updateData
}: {
  readonly projectSlug: string;
  readonly detail: ChecklistDetail;
  readonly client: ApiClient;
  readonly reload: () => Promise<ChecklistDetail>;
  readonly updateData: (updater: (current: ChecklistDetail) => ChecklistDetail) => void;
}) {
  const [handoffState, setHandoffState] = useState<"idle" | "submitting" | "ready" | "error">(
    detail.submittedAt ? "ready" : "idle"
  );
  const [copyLabel, setCopyLabel] = useState("复制结果");
  const items = useMemo(
    () => detail.groups.flatMap((group) => group.items),
    [detail.groups]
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
    setHandoffState("idle");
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
    setHandoffState("idle");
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
    setHandoffState("idle");
  }

  async function refreshAfterConflict(): Promise<void> {
    await reload();
    setHandoffState("idle");
  }

  async function handoff(): Promise<void> {
    setHandoffState("submitting");
    try {
      const response = await submitChecklist(client, projectSlug, detail.slug);
      updateData((current) => ({ ...current, submittedAt: response.submittedAt }));
      setHandoffState("ready");
    } catch {
      setHandoffState("error");
    }
  }

  async function copyResults(): Promise<void> {
    try {
      await navigator.clipboard.writeText(toMarkdown(detail));
      setCopyLabel("已复制");
      setTimeout(() => setCopyLabel("复制结果"), 1500);
    } catch {
      setCopyLabel("复制失败");
    }
  }

  return (
    <main className={styles.page}>
      <PageHeader
        eyebrow={detail.eyebrow ?? "人工验收单"}
        title={detail.title}
        {...(detail.lede !== undefined ? { description: detail.lede } : {})}
        actions={
          detail.submittedAt ? (
            <span className={styles.submitted}>已交接 · {formatTime(detail.submittedAt)}</span>
          ) : (
            <span className={styles.draft}>尚未交接</span>
          )
        }
      />

      <section className={styles.summary} aria-label="验收进度">
        <div><strong>{items.length}</strong><span>检查项</span></div>
        <div><strong>{counts.passed}</strong><span>通过</span></div>
        <div><strong>{counts.failed}</strong><span>未通过</span></div>
        <div><strong>{counts.skipped}</strong><span>跳过</span></div>
        <div><strong>{counts.pending}</strong><span>待检查</span></div>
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
          <strong>{counts.pending === 0 ? "本轮已全部标记" : `还有 ${counts.pending} 项未标记`}</strong>
          <span>提交后 agent 才会把这一轮结果视为可处理反馈。</span>
        </div>
        <div className={styles.handoffActions}>
          <button type="button" className="button" onClick={() => void copyResults()}>
            {copyLabel}
          </button>
          <button
            type="button"
            className="button button--primary"
            disabled={handoffState === "submitting"}
            onClick={() => void handoff()}
          >
            {handoffState === "submitting" ? "正在交接…" : "交给 agent"}
          </button>
        </div>
        {handoffState === "ready" ? (
          <p className={styles.feedbackAddress}>
            Feedback 地址：<code>{feedbackUrl}</code>
          </p>
        ) : null}
        {handoffState === "error" ? <p className={styles.errorText}>提交失败，请重试。</p> : null}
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
  if (risk === "crit") return "高风险 · 错了会花钱或丢数据";
  if (risk === "warn") return "边界风险 · 可能误伤";
  return "体验检查 · 观感与可用性";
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
  return new Intl.DateTimeFormat("zh-CN", {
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
