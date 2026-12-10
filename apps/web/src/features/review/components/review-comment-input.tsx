"use client";

import { REVIEW_COMMENT_MAX_LENGTH } from "../types";
import { useT } from "../../../lib/i18n";

export function ReviewCommentInput({
  value,
  disabled = false,
  onChange
}: {
  readonly value: string;
  readonly disabled?: boolean;
  readonly onChange: (value: string) => void;
}) {
  const t = useT();
  const remaining = REVIEW_COMMENT_MAX_LENGTH - value.length;

  return (
    <label className="stack">
      <span className="muted">{t("备注", "Comment")}</span>
      <textarea
        className="button"
        style={{ justifyContent: "start", minHeight: 110, resize: "vertical" }}
        disabled={disabled}
        maxLength={REVIEW_COMMENT_MAX_LENGTH}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <span className="muted">{t(`${remaining} 字可用`, `${remaining} characters left`)}</span>
    </label>
  );
}
