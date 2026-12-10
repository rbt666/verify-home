export function ReviewSubmitButton({
  disabled,
  submitting
}: {
  readonly disabled?: boolean;
  readonly submitting?: boolean;
}) {
  return (
    <button className="button button--primary" type="submit" disabled={disabled || submitting}>
      {submitting ? "提交中" : "提交验收"}
    </button>
  );
}
