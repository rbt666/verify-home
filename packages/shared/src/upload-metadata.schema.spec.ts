import { describe, expect, it } from "vitest";

import {
  ApiErrorCode,
  ApiErrorCodeValues,
  ApiTokenScope,
  ApiTokenScopeValues,
  Environment,
  EnvironmentValues,
  ProjectRole,
  ProjectRoleValues,
  ReviewStatus,
  ReviewStatusValues,
  SourceType,
  SourceTypeValues,
  UploadStatus,
  UploadStatusValues,
  uploadMetadataSchema
} from "./index.js";

const buildValidMetadata = () => ({
  projectKey: "verify-home",
  requirementKey: "REQ-001",
  requirementTitle: "User login flow",
  title: "Login preview - staging - build 1024",
  environment: Environment.Staging,
  sourceType: SourceType.Playwright,
  sourceName: "external-web-e2e",
  branch: "feature/login",
  commitSha: "a1b2c3d4",
  buildNumber: "1024",
  appVersion: "1.3.0",
  deviceInfo: {
    viewport: "1440x900",
    browser: "Chrome 126",
    os: "macOS",
    deviceScaleFactor: 2
  },
  steps: [
    {
      clientStepId: "step-1",
      stepIndex: 1,
      title: "Open login page",
      action: "navigate",
      description: "Navigate to /login",
      pageName: "LoginPage",
      pageUrl: "https://staging.example.com/login",
      screenshotFile: "step-1.png",
      capturedAt: "2026-07-07T01:00:00.000Z",
      metadata: {
        selector: null
      }
    }
  ]
});

describe("uploadMetadataSchema", () => {
  it("accepts valid upload metadata", () => {
    const result = uploadMetadataSchema.safeParse(buildValidMetadata());

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.requirementKey).toBe("REQ-001");
      expect(result.data.steps).toHaveLength(1);
    }
  });

  it("rejects missing requirementKey", () => {
    const metadata = buildValidMetadata();
    Reflect.deleteProperty(metadata, "requirementKey");

    const result = uploadMetadataSchema.safeParse(metadata);

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path.join(".") === "requirementKey")).toBe(true);
    }
  });

  it("rejects empty steps", () => {
    const result = uploadMetadataSchema.safeParse({
      ...buildValidMetadata(),
      steps: []
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path.join(".") === "steps")).toBe(true);
    }
  });

  it("rejects duplicate stepIndex values", () => {
    const firstStep = buildValidMetadata().steps[0];
    const result = uploadMetadataSchema.safeParse({
      ...buildValidMetadata(),
      steps: [
        firstStep,
        {
          ...firstStep,
          clientStepId: "step-2",
          title: "Submit credentials",
          screenshotFile: "step-2.png"
        }
      ]
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path.join(".") === "steps.1.stepIndex")).toBe(true);
    }
  });

  it("rejects invalid environment", () => {
    const result = uploadMetadataSchema.safeParse({
      ...buildValidMetadata(),
      environment: "production"
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path.join(".") === "environment")).toBe(true);
    }
  });

  it("rejects invalid pageUrl", () => {
    const metadata = buildValidMetadata();
    const result = uploadMetadataSchema.safeParse({
      ...metadata,
      steps: [
        {
          ...metadata.steps[0],
          pageUrl: "not-a-url"
        }
      ]
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path.join(".") === "steps.0.pageUrl")).toBe(true);
    }
  });

  it("rejects overlong string fields", () => {
    const result = uploadMetadataSchema.safeParse({
      ...buildValidMetadata(),
      requirementKey: "R".repeat(129)
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path.join(".") === "requirementKey")).toBe(true);
    }
  });

  it("accepts a markdown report and trims its edges", () => {
    const report = "| 用例 | 结果 |\n|:--|--:|\n| 登录 | 通过 |";

    const result = uploadMetadataSchema.safeParse({
      ...buildValidMetadata(),
      reportMarkdown: `\n\n${report}\n\n`
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.reportMarkdown).toBe(report);
    }
  });

  it("treats reportMarkdown as optional", () => {
    const result = uploadMetadataSchema.safeParse(buildValidMetadata());

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.reportMarkdown).toBeUndefined();
    }
  });

  it("rejects an empty or whitespace-only markdown report", () => {
    for (const reportMarkdown of ["", "   \n\t "]) {
      const result = uploadMetadataSchema.safeParse({
        ...buildValidMetadata(),
        reportMarkdown
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues.some((issue) => issue.path.join(".") === "reportMarkdown")).toBe(true);
      }
    }
  });

  it("rejects an overlong markdown report", () => {
    const result = uploadMetadataSchema.safeParse({
      ...buildValidMetadata(),
      reportMarkdown: "r".repeat(65_537)
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path.join(".") === "reportMarkdown")).toBe(true);
    }
  });

  it("rejects a non-string markdown report", () => {
    const result = uploadMetadataSchema.safeParse({
      ...buildValidMetadata(),
      reportMarkdown: { table: true }
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path.join(".") === "reportMarkdown")).toBe(true);
    }
  });
});

describe("stable shared constants", () => {
  it("exports stable enum values", () => {
    expect(UploadStatusValues).toEqual([
      "created",
      "uploading",
      "processing",
      "ready",
      "failed",
      "expired",
      "deleted"
    ]);
    expect(ReviewStatusValues).toEqual(["pending", "approved", "rejected", "needs_changes"]);
    expect(EnvironmentValues).toEqual(["dev", "staging", "prod_like", "other"]);
    expect(SourceTypeValues).toEqual(["manual", "playwright", "cypress", "app_sdk", "other"]);
    expect(ProjectRoleValues).toEqual(["owner", "developer", "reviewer", "viewer"]);
    expect(ApiTokenScopeValues).toEqual([
      "web-preview:write",
      "preview:write",
      "preview:read",
      "project:read",
      "checklist:write",
      "checklist:read"
    ]);

    expect(UploadStatus.Ready).toBe("ready");
    expect(ReviewStatus.NeedsChanges).toBe("needs_changes");
    expect(Environment.ProdLike).toBe("prod_like");
    expect(SourceType.AppSdk).toBe("app_sdk");
    expect(ProjectRole.Owner).toBe("owner");
    expect(ApiTokenScope.PreviewWrite).toBe("preview:write");
  });

  it("exports stable error codes", () => {
    expect(ApiErrorCodeValues).toEqual([
      "UNAUTHORIZED",
      "FORBIDDEN",
      "TOKEN_EXPIRED",
      "VALIDATION_ERROR",
      "PAYLOAD_TOO_LARGE",
      "UNSUPPORTED_MEDIA_TYPE",
      "NOT_FOUND",
      "PROJECT_NOT_FOUND",
      "REQUIREMENT_NOT_FOUND",
      "CONFLICT",
      "IDEMPOTENCY_CONFLICT",
      "STORAGE_UPLOAD_FAILED",
      "SHARE_LINK_EXPIRED",
      "RATE_LIMITED",
      "INTERNAL_ERROR"
    ]);
    expect(ApiErrorCode.ValidationError).toBe("VALIDATION_ERROR");
  });
});
