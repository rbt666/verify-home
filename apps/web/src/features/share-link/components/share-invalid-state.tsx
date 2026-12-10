"use client";

import { FeedbackState } from "../../../components/feedback/feedback-state";
import { useT } from "../../../lib/i18n";

export function ShareInvalidState() {
  const t = useT();
  return (
    <FeedbackState
      title={t("分享链接无效", "Invalid share link")}
      message={t("链接可能已撤销、输入错误，或不属于任何预览记录。", "The link may have been revoked or mistyped.")}
      tone="forbidden"
    />
  );
}
