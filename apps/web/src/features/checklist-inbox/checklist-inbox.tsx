"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { EmptyState } from "../../components/feedback/empty-state";
import { ErrorState } from "../../components/feedback/error-state";
import { LoadingState } from "../../components/feedback/loading-state";
import { PageHeader } from "../../components/layout/page-header";
import { createApiClient, getApiBaseUrl } from "../../lib/api-client/client";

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
      <PageHeader title="验收单" description="Agent 做完后推送到这里，逐项确认，再交回给它。" />
      {state.status === "loading" ? <LoadingState message="正在加载验收单" /> : null}
      {state.status === "error" ? <ErrorState error={state.error} /> : null}
      {state.status === "success" ? <ChecklistList checklists={state.data} /> : null}
    </main>
  );
}

export function ChecklistList({ checklists }: { readonly checklists: readonly ChecklistSummary[] }) {
  if (checklists.length === 0) {
    return (
      <>
        <EmptyState title="还没有验收单" message="接上 Agent 后，对它说：“做完后用 verify-home 发一张验收单给我。”" />
        <div><Link className="button button--primary" href="/agent-access">接入 Agent</Link></div>
      </>
    );
  }
  const open = checklists.filter((checklist) => checklist.submittedAt === null);
  const done = checklists.filter((checklist) => checklist.submittedAt !== null);
  return (
    <>
      <Section title="待验收" empty="都处理完了。" checklists={open} />
      {done.length > 0 ? <Section title="已交回" empty="" checklists={done} /> : null}
    </>
  );
}

function Section({ title, empty, checklists }: {
  readonly title: string;
  readonly empty: string;
  readonly checklists: readonly ChecklistSummary[];
}) {
  return (
    <section className="stack" aria-label={title}>
      <h2 className="section-title">{title}（{checklists.length}）</h2>
      {checklists.length === 0 ? <p className="muted">{empty}</p> : null}
      <ul className="checklist-inbox">
        {checklists.map((checklist) => (
          <li key={`${checklist.project.slug}/${checklist.slug}`}>
            <Link className="surface" href={`/projects/${encodeURIComponent(checklist.project.slug)}/checklists/${encodeURIComponent(checklist.slug)}`}>
              <strong>{checklist.title}</strong>
              <small className="muted">
                {checklist.project.name} · {checklist.requirementKey} · {new Date(checklist.updatedAt).toLocaleString()}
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
    counts.pending > 0 ? `${counts.pending} 项待检查` : "",
    counts.failed > 0 ? `${counts.failed} 项未通过` : "",
    counts.passed > 0 ? `${counts.passed} 项通过` : "",
    counts.skipped > 0 ? `${counts.skipped} 项跳过` : ""
  ].filter(Boolean).join("，");
}
