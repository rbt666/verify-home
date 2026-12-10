import { FeedbackState } from "./feedback-state";

export function LoadingState({ message = "正在加载数据" }: { readonly message?: string }) {
  return <FeedbackState title="加载中" message={message} tone="loading" />;
}
