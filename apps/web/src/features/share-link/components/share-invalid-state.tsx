import { FeedbackState } from "../../../components/feedback/feedback-state";

export function ShareInvalidState() {
  return (
    <FeedbackState
      title="分享链接无效"
      message="链接可能已撤销、输入错误，或不属于任何预览记录。"
      tone="forbidden"
    />
  );
}
