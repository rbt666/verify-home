"use client";

import { ReviewStatusValues, type ReviewStatus } from "@verify-home/shared";

const LABELS: Readonly<Record<ReviewStatus, string>> = {
  pending: "待验收",
  approved: "通过",
  rejected: "拒绝",
  needs_changes: "需修改"
};

export function ReviewStatusSelector({
  value,
  disabled = false,
  onChange
}: {
  readonly value: ReviewStatus;
  readonly disabled?: boolean;
  readonly onChange: (status: ReviewStatus) => void;
}) {
  return (
    <label className="stack">
      <span className="muted">验收状态</span>
      <select
        className="button"
        disabled={disabled}
        value={value}
        onChange={(event) => onChange(event.target.value as ReviewStatus)}
      >
        {ReviewStatusValues.map((status) => (
          <option key={status} value={status}>
            {LABELS[status]}
          </option>
        ))}
      </select>
    </label>
  );
}
