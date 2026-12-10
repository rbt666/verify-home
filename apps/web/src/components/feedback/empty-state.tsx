"use client";

import { FeedbackState } from "./feedback-state";
import { useT } from "../../lib/i18n";

export function EmptyState({
  title,
  message
}: {
  readonly title?: string;
  readonly message?: string;
}) {
  const t = useT();
  return <FeedbackState title={title ?? t("暂无数据", "Nothing here yet")} message={message ?? t("当前筛选条件下没有可展示内容。", "Nothing matches the current filters.")} />;
}
