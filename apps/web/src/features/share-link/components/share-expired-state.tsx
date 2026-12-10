import { FeedbackState } from "../../../components/feedback/feedback-state";

export function ShareExpiredState() {
  return (
    <FeedbackState
      title="分享链接已过期"
      message="请联系项目成员重新创建分享链接。"
      tone="forbidden"
    />
  );
}
