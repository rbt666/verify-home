"use client";

import { useState } from "react";
import { ReviewStatus, type ReviewStatus as ReviewStatusValue } from "@verify-home/shared";

import { ErrorState } from "../../../components/feedback/error-state";
import { LoadingState } from "../../../components/feedback/loading-state";
import type { ApiClient } from "../../../lib/api-client/client";
import { LatestReviewSummary } from "./latest-review-summary";
import { ReviewCommentInput } from "./review-comment-input";
import { ReviewStatusSelector } from "./review-status-selector";
import { ReviewSubmitButton } from "./review-submit-button";
import { useLatestReview } from "../hooks/use-latest-review";
import { useSubmitReview } from "../hooks/use-submit-review";
import { useT } from "../../../lib/i18n";

export function ReviewPanel({
  runId,
  canSubmit = true,
  client
}: {
  readonly runId: string;
  readonly canSubmit?: boolean;
  readonly client?: ApiClient;
}) {
  const t = useT();
  const [status, setStatus] = useState<ReviewStatusValue>(ReviewStatus.Pending);
  const [comment, setComment] = useState("");
  const latest = useLatestReview(runId, { client });
  const mutation = useSubmitReview(runId, {
    client,
    onSuccess: () => {
      void latest.refresh();
    }
  });
  const disabled = !canSubmit || mutation.isSubmitting;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await mutation.submit({
      status,
      ...(comment.trim().length > 0 ? { comment } : {})
    });
    setComment("");
  }

  return (
    <section className="surface panel stack">
      <h2 className="run-list__title">{t("验收", "Review")}</h2>
      {latest.state.status === "loading" || latest.state.status === "idle" ? (
        <LoadingState message={t("正在加载最近验收记录", "Loading the latest review")} />
      ) : null}
      {latest.state.status === "error" ? <ErrorState error={latest.state.error} /> : null}
      {latest.state.status === "success" ? (
        <LatestReviewSummary review={latest.state.data} />
      ) : null}
      <form className="stack" onSubmit={handleSubmit}>
        <ReviewStatusSelector value={status} disabled={disabled} onChange={setStatus} />
        <ReviewCommentInput value={comment} disabled={disabled} onChange={setComment} />
        {!canSubmit ? <p className="muted">{t("当前访问身份不能提交验收。", "You cannot review this run.")}</p> : null}
        {mutation.state.status === "error" ? <ErrorState error={mutation.state.error} /> : null}
        <ReviewSubmitButton disabled={!canSubmit} submitting={mutation.isSubmitting} />
      </form>
    </section>
  );
}
