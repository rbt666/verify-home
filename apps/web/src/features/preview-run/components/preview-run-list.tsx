"use client";

import Link from "next/link";

import { ReviewStatusBadge, UploadStatusBadge } from "../../../components/data-display/status-badge";
import { formatDateTime } from "../../../lib/date";
import type { PreviewRunListItem } from "../types";
import { useT } from "../../../lib/i18n";

export function PreviewRunList({
  projectSlug,
  runs
}: {
  readonly projectSlug: string;
  readonly runs: readonly PreviewRunListItem[];
}) {
  const t = useT();
  return (
    <div className="submission-grid">
      {runs.map((run) => (
        <article className="submission-card" key={run.id}>
          <Link
            className="submission-card__cover"
            href={`/projects/${encodeURIComponent(projectSlug)}/requirements/${encodeURIComponent(
              run.requirement.key
            )}/runs/${encodeURIComponent(run.id)}`}
          >
            {run.coverScreenshot ? (
              <img
                alt={t(`${run.title} 的第一张截图`, `First screenshot of ${run.title}`)}
                height={run.coverScreenshot.height}
                loading="lazy"
                src={run.coverScreenshot.url}
                width={run.coverScreenshot.width}
              />
            ) : (
              <span className="submission-card__empty-cover">
                <span aria-hidden="true">▧</span>
                {t("暂无截图", "No screenshot")}
              </span>
            )}
          </Link>
          <div className="submission-card__body">
            <div className="submission-card__badges">
              {run.uploadStatus ? <UploadStatusBadge status={run.uploadStatus} /> : null}
              <ReviewStatusBadge status={run.reviewStatus} />
            </div>
            <div>
              <p className="submission-card__requirement">
                {run.requirement.key} · {run.requirement.title}
              </p>
              <h3 className="submission-card__title">
                <Link
                  href={`/projects/${encodeURIComponent(projectSlug)}/requirements/${encodeURIComponent(
                    run.requirement.key
                  )}/runs/${encodeURIComponent(run.id)}`}
                >
                  {run.title}
                </Link>
              </h3>
            </div>
            <div className="submission-card__meta">
              <span>{run.environment ?? t("未知环境", "Unknown environment")}</span>
              <span>{t(`${run.stepCount} 个步骤`, `Steps: ${run.stepCount}`)}</span>
              <time dateTime={run.createdAt}>{formatDateTime(run.createdAt)}</time>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
