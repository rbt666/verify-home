"use client";

import { ReviewStatusValues, type ReviewStatus } from "@verify-home/shared";

import { reviewStatusLabel } from "../../../components/data-display/status-badge";
import { useT } from "../../../lib/i18n";

export function ReviewStatusSelector({
  value,
  disabled = false,
  onChange
}: {
  readonly value: ReviewStatus;
  readonly disabled?: boolean;
  readonly onChange: (status: ReviewStatus) => void;
}) {
  const t = useT();
  return (
    <label className="stack">
      <span className="muted">{t("验收状态", "Status")}</span>
      <select
        className="button"
        disabled={disabled}
        value={value}
        onChange={(event) => onChange(event.target.value as ReviewStatus)}
      >
        {ReviewStatusValues.map((status) => (
          <option key={status} value={status}>
            {reviewStatusLabel(status, t)}
          </option>
        ))}
      </select>
    </label>
  );
}
