"use client";

import { FeedbackState } from "./feedback-state";
import { useT } from "../../lib/i18n";

export function ForbiddenState() {
  const t = useT();
  return (
    <FeedbackState
      title={t("没有访问权限", "No access")}
      message={t("当前账号或分享凭证不能查看这个预览记录。", "This account or share link cannot view this run.")}
      tone="forbidden"
    />
  );
}
