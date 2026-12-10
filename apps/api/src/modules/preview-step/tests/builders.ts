import type {
  PersistablePreviewStepInput,
  PreviewStepCreateInput
} from "../ports/preview-step-repository.js";

export const defaultRunId = "11111111-1111-1111-1111-111111111111";

export function buildPreviewStepCreateInput(
  overrides: Partial<PreviewStepCreateInput> = {}
): PreviewStepCreateInput {
  return {
    stepIndex: 1,
    clientStepId: "client-step-1",
    title: "Open login page",
    action: "navigate",
    description: "Navigate to the login page",
    pageName: "LoginPage",
    pageUrl: "https://staging.example.com/login",
    screenshotAssetId: "22222222-2222-2222-2222-222222222222",
    capturedAt: new Date("2026-07-07T01:00:00.000Z"),
    durationMs: 120,
    metadata: {
      selector: "#login"
    },
    ...overrides
  };
}

export function buildPersistablePreviewStepInput(
  overrides: Partial<PersistablePreviewStepInput> = {}
): PersistablePreviewStepInput {
  return {
    stepIndex: 1,
    screenshotAssetId: "22222222-2222-2222-2222-222222222222",
    title: "Open login page",
    ...overrides
  };
}
