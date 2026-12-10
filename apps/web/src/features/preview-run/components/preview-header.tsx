import { ReviewStatusBadge, UploadStatusBadge } from "../../../components/data-display/status-badge";
import { PageHeader } from "../../../components/layout/page-header";
import { formatDateTime } from "../../../lib/date";
import type { PreviewRunDetail } from "../types";

export function PreviewHeader({
  run,
  actions
}: {
  readonly run: PreviewRunDetail;
  readonly actions?: React.ReactNode;
}) {
  return (
    <PageHeader
      eyebrow={`${run.project.name} / ${run.requirement.key}`}
      title={run.title}
      description={`创建于 ${formatDateTime(run.createdAt)}，共 ${run.steps.length} 个步骤。`}
      actions={
        <>
          {run.uploadStatus ? <UploadStatusBadge status={run.uploadStatus} /> : null}
          <ReviewStatusBadge status={run.reviewStatus} />
          {actions}
        </>
      }
    />
  );
}
