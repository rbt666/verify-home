"use client";

import { isUnauthorizedError, toDisplayError } from "../../lib/api-client/errors";
import { getLoginUrl } from "../../lib/api-client/client";
import { FeedbackState } from "./feedback-state";
import { useT } from "../../lib/i18n";

export function ErrorState({
  error,
  title
}: {
  readonly error: unknown;
  readonly title?: string;
}) {
  const t = useT();
  const displayError = toDisplayError(error);

  if (isUnauthorizedError(error)) {
    return (
      <FeedbackState
        title={t("需要先登录", "Sign in first")}
        message={t("登录后会自动回到本页。", "You will come back to this page afterwards.")}
        tone="error"
        error={displayError}
        action={
          <a className="button" href={getLoginUrl()}>
            {t("去登录", "Sign in")}
          </a>
        }
      />
    );
  }

  return (
    <FeedbackState
      title={title ?? t("加载失败", "Could not load")}
      message={t("请稍后重试，或根据 requestId 查询后端日志。", "Try again later, or look up the requestId in the server log.")}
      tone="error"
      error={displayError}
    />
  );
}
