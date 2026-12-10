"use client";

import { FeedbackState } from "../../../components/feedback/feedback-state";
import { useT } from "../../../lib/i18n";

export function ShareExpiredState() {
  const t = useT();
  return (
    <FeedbackState
      title={t("分享链接已过期", "Share link expired")}
      message={t("请联系项目成员重新创建分享链接。", "Ask a project member for a new link.")}
      tone="forbidden"
    />
  );
}
