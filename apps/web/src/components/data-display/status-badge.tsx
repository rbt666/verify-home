"use client";

import type { ReviewStatus, UploadStatus } from "@verify-home/shared";
import { type Translate, useT } from "../../lib/i18n";

export function reviewStatusLabel(status: ReviewStatus, t: Translate): string {
  return {
    pending: t("待验收", "To review"),
    approved: t("通过", "Approved"),
    rejected: t("拒绝", "Rejected"),
    needs_changes: t("需修改", "Needs changes")
  }[status];
}

function uploadStatusLabel(status: UploadStatus, t: Translate): string {
  return {
    created: t("已创建", "Created"),
    uploading: t("上传中", "Uploading"),
    processing: t("处理中", "Processing"),
    ready: t("可查看", "Ready"),
    failed: t("失败", "Failed"),
    expired: t("已过期", "Expired"),
    deleted: t("已删除", "Deleted")
  }[status];
}

export function ReviewStatusBadge({ status }: { readonly status: ReviewStatus }) {
  const t = useT();
  return <span className={`status-pill status-pill--${status}`}>{reviewStatusLabel(status, t)}</span>;
}

export function UploadStatusBadge({ status }: { readonly status: UploadStatus }) {
  const t = useT();
  return <span className={`status-pill status-pill--${status}`}>{uploadStatusLabel(status, t)}</span>;
}
