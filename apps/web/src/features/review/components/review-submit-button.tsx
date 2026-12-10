"use client";

import { useT } from "../../../lib/i18n";

export function ReviewSubmitButton({
  disabled,
  submitting
}: {
  readonly disabled?: boolean;
  readonly submitting?: boolean;
}) {
  const t = useT();
  return (
    <button className="button button--primary" type="submit" disabled={disabled || submitting}>
      {submitting ? t("提交中", "Submitting") : t("提交验收", "Submit review")}
    </button>
  );
}
