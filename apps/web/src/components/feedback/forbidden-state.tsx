import { FeedbackState } from "./feedback-state";

export function ForbiddenState() {
  return (
    <FeedbackState
      title="没有访问权限"
      message="当前账号或分享凭证不能查看这个预览记录。"
      tone="forbidden"
    />
  );
}
