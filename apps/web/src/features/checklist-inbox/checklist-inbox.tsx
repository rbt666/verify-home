"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { EmptyState } from "../../components/feedback/empty-state";
import { ErrorState } from "../../components/feedback/error-state";
import { LoadingState } from "../../components/feedback/loading-state";
import { PageHeader } from "../../components/layout/page-header";
import { createApiClient, getApiBaseUrl } from "../../lib/api-client/client";
import { formatDateTime } from "../../lib/date";
import { useT } from "../../lib/i18n";
import { translate } from "../../lib/locale";

export interface ChecklistSummary {
  readonly slug: string;
  readonly title: string;
  readonly submittedAt: string | null;
  readonly updatedAt: string;
  readonly requirementKey: string;
  readonly project: { readonly slug: string; readonly name: string };
  readonly counts: Readonly<Record<"pending" | "passed" | "failed" | "skipped", number>>;
}

type State =
  | { readonly status: "loading" }
  | { readonly status: "error"; readonly error: unknown }
  | { readonly status: "success"; readonly data: readonly ChecklistSummary[] };

export function ChecklistInbox() {
  const t = useT();
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    createApiClient({ baseUrl: getApiBaseUrl() })
      .get<{ data: ChecklistSummary[] }>("/api/v1/checklists")
      .then(({ data }) => {
        if (!cancelled) setState({ status: "success", data });
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ status: "error", error });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="page-frame">
      <PageHeader title={t("验收单", "Checklists")} description={t("Agent 做完后推送到这里，逐项确认，再交回给它。", "Your agent sends checklists here. Go through them and hand them back.")} />
      {state.status === "loading" ? <LoadingState message={t("正在加载验收单", "Loading checklists")} /> : null}
      {state.status === "error" ? <ErrorState error={state.error} /> : null}
      {state.status === "success" ? <ChecklistList checklists={state.data} /> : null}
    </main>
  );
}

export function ChecklistList({ checklists }: { readonly checklists: readonly ChecklistSummary[] }) {
  const t = useT();
  if (checklists.length === 0) {
    return (
      <>
        <EmptyState title={t("还没有验收单", "No checklists yet")} message={t("接上 Agent 后，对它说：“做完后用 verify-home 发一张验收单给我。”", "Connect your agent and tell it: \"When you're done, send me a checklist with verify-home.\"")} />
        <div><Link className="button button--primary" href="/agent-access">{t("接入 Agent", "Connect an agent")}</Link></div>
      </>
    );
  }
  const open = checklists.filter((checklist) => checklist.submittedAt === null);
  const done = checklists.filter((checklist) => checklist.submittedAt !== null);
  return (
    <>
      <Section title={t("待验收", "To review")} empty={t("都处理完了。", "All done.")} checklists={open} />
      {done.length > 0 ? <Section title={t("已交回", "Handed back")} empty="" checklists={done} /> : null}
    </>
  );
}

function Section({ title, empty, checklists }: {
  readonly title: string;
  readonly empty: string;
  readonly checklists: readonly ChecklistSummary[];
}) {
  const t = useT();
  return (
    <section className="stack" aria-label={title}>
      <h2 className="section-title">{t(`${title}（${checklists.length}）`, `${title} (${checklists.length})`)}</h2>
      {checklists.length === 0 ? <p className="muted">{empty}</p> : null}
      <ul className="checklist-inbox">
        {checklists.map((checklist) => (
          <li key={`${checklist.project.slug}/${checklist.slug}`}>
            <Link className="surface" href={`/projects/${encodeURIComponent(checklist.project.slug)}/checklists/${encodeURIComponent(checklist.slug)}`}>
              <strong>{checklist.title}</strong>
              <small className="muted">
                {checklist.project.name} · {checklist.requirementKey} · {formatDateTime(checklist.updatedAt)}
              </small>
              <small>{describeProgress(checklist.counts)}</small>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function describeProgress(counts: ChecklistSummary["counts"]): string {
  return [
    counts.pending > 0 ? translate(`${counts.pending} 项待检查`, `${counts.pending} to check`) : "",
    counts.failed > 0 ? translate(`${counts.failed} 项未通过`, `${counts.failed} failed`) : "",
    counts.passed > 0 ? translate(`${counts.passed} 项通过`, `${counts.passed} passed`) : "",
    counts.skipped > 0 ? translate(`${counts.skipped} 项跳过`, `${counts.skipped} skipped`) : ""
  ].filter(Boolean).join(translate("，", ", "));
}
