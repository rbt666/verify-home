"use client";

import { FeedbackState } from "./feedback-state";
import { useT } from "../../lib/i18n";

export function LoadingState({ message }: { readonly message?: string }) {
  const t = useT();
  return <FeedbackState title={t("加载中", "Loading")} message={message ?? t("正在加载数据", "Loading data")} tone="loading" />;
}
