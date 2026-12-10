import { Environment, SourceType, type UploadMetadata } from "@verify-home/shared";

import { pngBytes } from "../../asset/tests/builders.js";
import type { PreviewRunUploadFile } from "../application/services/preview-run-upload.service.js";

export function buildUploadMetadata(overrides: Partial<UploadMetadata> = {}): UploadMetadata {
  return {
    projectKey: "verify-home",
    requirementKey: "REQ-001",
    requirementTitle: "Login flow",
    title: "Login flow preview",
    environment: Environment.Staging,
    sourceType: SourceType.Playwright,
    sourceName: "web-e2e",
    branch: "feature/login",
    commitSha: "abc123",
    buildNumber: "1024",
    appVersion: "1.2.3",
    deviceInfo: {
      viewport: "1440x900",
      browser: "Chrome"
    },
    steps: [
      {
        clientStepId: "client-step-1",
        stepIndex: 1,
        title: "Open login page",
        action: "navigate",
        pageName: "LoginPage",
        pageUrl: "https://staging.example.com/login",
        screenshotFile: "step-1.png",
        capturedAt: "2026-07-07T01:00:00.000Z",
        metadata: {
          selector: "#login"
        }
      }
    ],
    ...overrides
  };
}

export function buildUploadFile(
  overrides: Partial<PreviewRunUploadFile> = {}
): PreviewRunUploadFile {
  return {
    filename: "step-1.png",
    contentType: "image/png",
    body: pngBytes(),
    ...overrides
  };
}
