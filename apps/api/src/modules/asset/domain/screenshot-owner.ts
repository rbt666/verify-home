/**
 * 一张截图恰好有一个业务归属：PreviewRun 的某一步，或某个验收项结果。
 * 判别联合让「两者都填」和「两者都不填」在类型层面就不可表达，
 * 与数据库的 CHECK num_nonnulls(run_id, checklist_item_result_id) = 1 对齐。
 */
export type ScreenshotOwner =
  | {
      readonly kind: "preview-step";
      readonly runId: string;
      readonly stepId?: string;
      readonly stepIndex: number;
    }
  | {
      readonly kind: "checklist-result";
      readonly checklistItemResultId: string;
    };

export function previewStepOwner(input: {
  runId: string;
  stepId?: string;
  stepIndex: number;
}): ScreenshotOwner {
  return {
    kind: "preview-step",
    runId: input.runId,
    ...(input.stepId !== undefined ? { stepId: input.stepId } : {}),
    stepIndex: input.stepIndex
  };
}

export function checklistResultOwner(checklistItemResultId: string): ScreenshotOwner {
  return { kind: "checklist-result", checklistItemResultId };
}
