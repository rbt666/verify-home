import { ReviewStatusBadge } from "../../../components/data-display/status-badge";
import { formatDateTime } from "../../../lib/date";
import type { Review } from "../types";

export function LatestReviewSummary({ review }: { readonly review: Review | null }) {
  if (!review) {
    return <p className="muted">暂无验收记录。</p>;
  }

  return (
    <div className="stack">
      <div className="toolbar">
        <ReviewStatusBadge status={review.status} />
        <span className="muted">{formatDateTime(review.createdAt)}</span>
      </div>
      {review.comment ? <p>{review.comment}</p> : <p className="muted">没有备注。</p>}
    </div>
  );
}
