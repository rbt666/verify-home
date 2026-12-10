import { isUnauthorizedError, toDisplayError } from "../../lib/api-client/errors";
import { getLoginUrl } from "../../lib/api-client/client";
import { FeedbackState } from "./feedback-state";

export function ErrorState({
  error,
  title = "加载失败"
}: {
  readonly error: unknown;
  readonly title?: string;
}) {
  const displayError = toDisplayError(error);

  if (isUnauthorizedError(error)) {
    return (
      <FeedbackState
        title="需要先登录"
        message="登录后会自动回到本页。"
        tone="error"
        error={displayError}
        action={
          <a className="button" href={getLoginUrl()}>
            去登录
          </a>
        }
      />
    );
  }

  return (
    <FeedbackState
      title={title}
      message="请稍后重试，或根据 requestId 查询后端日志。"
      tone="error"
      error={displayError}
    />
  );
}
