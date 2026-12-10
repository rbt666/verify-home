"use client";

import { ReviewStatusBadge } from "../../../components/data-display/status-badge";
import { formatDateTime } from "../../../lib/date";
import type { Review } from "../types";
import { useT } from "../../../lib/i18n";

export function LatestReviewSummary({ review }: { readonly review: Review | null }) {
  const t = useT();
  if (!review) {
    return <p className="muted">{t("暂无验收记录。", "Not reviewed yet.")}</p>;
  }

  return (
    <div className="stack">
      <div className="toolbar">
        <ReviewStatusBadge status={review.status} />
        <span className="muted">{formatDateTime(review.createdAt)}</span>
      </div>
      {review.comment ? <p>{review.comment}</p> : <p className="muted">{t("没有备注。", "No comment.")}</p>}
    </div>
  );
}
