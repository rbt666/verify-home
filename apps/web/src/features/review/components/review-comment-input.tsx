"use client";

import { REVIEW_COMMENT_MAX_LENGTH } from "../types";

export function ReviewCommentInput({
  value,
  disabled = false,
  onChange
}: {
  readonly value: string;
  readonly disabled?: boolean;
  readonly onChange: (value: string) => void;
}) {
  const remaining = REVIEW_COMMENT_MAX_LENGTH - value.length;

  return (
    <label className="stack">
      <span className="muted">备注</span>
      <textarea
        className="button"
        style={{ justifyContent: "start", minHeight: 110, resize: "vertical" }}
        disabled={disabled}
        maxLength={REVIEW_COMMENT_MAX_LENGTH}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <span className="muted">{remaining} 字可用</span>
    </label>
  );
}
