import { FeedbackState } from "./feedback-state";

export function EmptyState({
  title = "暂无数据",
  message = "当前筛选条件下没有可展示内容。"
}: {
  readonly title?: string;
  readonly message?: string;
}) {
  return <FeedbackState title={title} message={message} />;
}
