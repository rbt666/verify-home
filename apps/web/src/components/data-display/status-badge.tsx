import type { ReviewStatus, UploadStatus } from "@verify-home/shared";

const REVIEW_LABELS: Readonly<Record<ReviewStatus, string>> = {
  pending: "待验收",
  approved: "通过",
  rejected: "拒绝",
  needs_changes: "需修改"
};

const UPLOAD_LABELS: Readonly<Record<UploadStatus, string>> = {
  created: "已创建",
  uploading: "上传中",
  processing: "处理中",
  ready: "可查看",
  failed: "失败",
  expired: "已过期",
  deleted: "已删除"
};

export function ReviewStatusBadge({ status }: { readonly status: ReviewStatus }) {
  return <span className={`status-pill status-pill--${status}`}>{REVIEW_LABELS[status]}</span>;
}

export function UploadStatusBadge({ status }: { readonly status: UploadStatus }) {
  return <span className={`status-pill status-pill--${status}`}>{UPLOAD_LABELS[status]}</span>;
}
