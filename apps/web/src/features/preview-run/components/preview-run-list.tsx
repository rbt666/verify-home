import Link from "next/link";

import { ReviewStatusBadge, UploadStatusBadge } from "../../../components/data-display/status-badge";
import { formatDateTime } from "../../../lib/date";
import type { PreviewRunListItem } from "../types";

export function PreviewRunList({
  projectSlug,
  runs
}: {
  readonly projectSlug: string;
  readonly runs: readonly PreviewRunListItem[];
}) {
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
                alt={`${run.title} 的第一张截图`}
                height={run.coverScreenshot.height}
                loading="lazy"
                src={run.coverScreenshot.url}
                width={run.coverScreenshot.width}
              />
            ) : (
              <span className="submission-card__empty-cover">
                <span aria-hidden="true">▧</span>
                暂无截图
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
              <span>{run.environment ?? "未知环境"}</span>
              <span>{run.stepCount} 个步骤</span>
              <time dateTime={run.createdAt}>{formatDateTime(run.createdAt)}</time>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
