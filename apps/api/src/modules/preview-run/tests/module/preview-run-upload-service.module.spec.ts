import { describe, expect, it } from "vitest";

import { UploadStatus } from "@verify-home/shared";

import { RequirementService } from "../../../requirement/application/requirement.service.js";
import { FakeRequirementRepository } from "../../../requirement/tests/fakes.js";
import { PreviewRunUploadService } from "../../application/services/preview-run-upload.service.js";
import {
  IdempotencyConflictError,
  PreviewRunValidationError
} from "../../domain/errors.js";
import { IdempotencyKeyStatus } from "../../ports/repositories.js";
import { buildUploadFile, buildUploadMetadata } from "../builders.js";
import {
  FakeAssetPort,
  FakeIdempotencyRepository,
  FakePreviewRunRepository,
  FakePreviewStepPort,
  FixedClock,
  NoopTransactionPort
} from "../fakes.js";

describe("PreviewRunUploadService", () => {
  it("creates a ready preview run with requirement, assets, and steps", async () => {
    const context = newUploadServiceContext();

    const result = await context.service.createRunFromMultipart({
      actor: {
        projectId: "project-1",
        tokenId: "token-1"
      },
      metadata: buildUploadMetadata(),
      files: [buildUploadFile()],
      idempotencyKey: "upload-1"
    });

    expect(result).toMatchObject({
      id: "run-1",
      projectId: "project-1",
      status: UploadStatus.Ready,
      previewUrl: "https://verify.example.com/projects/verify-home/requirements/REQ-001/runs/run-1"
    });
    expect(context.previewRuns.all()).toHaveLength(1);
    expect(context.previewRuns.all()[0]).toMatchObject({
      uploadStatus: UploadStatus.Ready,
      coverAssetId: "asset-1",
      stepCount: 1,
      createdByTokenId: "token-1"
    });
    expect(await context.steps.listSteps("run-1")).toHaveLength(1);
    expect(context.assets.storedInputs).toHaveLength(1);
    expect(context.idempotency.all()[0]).toMatchObject({
      status: IdempotencyKeyStatus.Succeeded,
      responseRunId: "run-1",
      responseStatusCode: 201
    });
  });

  it("rejects invalid metadata before creating a run", async () => {
    const context = newUploadServiceContext();

    await expect(
      context.service.createRunFromMultipart({
        actor: {
          projectId: "project-1"
        },
        metadata: {
          ...buildUploadMetadata(),
          steps: []
        },
        files: [buildUploadFile()]
      })
    ).rejects.toThrow(PreviewRunValidationError);

    expect(context.previewRuns.all()).toHaveLength(0);
  });

  it("rejects missing screenshots before creating a run", async () => {
    const context = newUploadServiceContext();

    await expect(
      context.service.createRunFromMultipart({
        actor: {
          projectId: "project-1"
        },
        metadata: buildUploadMetadata(),
        files: []
      })
    ).rejects.toThrow(PreviewRunValidationError);

    expect(context.previewRuns.all()).toHaveLength(0);
  });

  it("marks the run and idempotency key failed when asset storage fails", async () => {
    const context = newUploadServiceContext();
    context.assets.failOnStore = true;

    await expect(
      context.service.createRunFromMultipart({
        actor: {
          projectId: "project-1"
        },
        metadata: buildUploadMetadata(),
        files: [buildUploadFile()],
        idempotencyKey: "upload-1"
      })
    ).rejects.toThrow("asset storage failed");

    expect(context.previewRuns.all()[0]).toMatchObject({
      uploadStatus: UploadStatus.Failed,
      summary: "asset storage failed"
    });
    expect(context.idempotency.all()[0]).toMatchObject({
      status: IdempotencyKeyStatus.Failed
    });
  });

  it("marks the run failed when step creation fails", async () => {
    const context = newUploadServiceContext();
    context.steps.failOnCreate = true;

    await expect(
      context.service.createRunFromMultipart({
        actor: {
          projectId: "project-1"
        },
        metadata: buildUploadMetadata(),
        files: [buildUploadFile()]
      })
    ).rejects.toThrow("step creation failed");

    expect(context.previewRuns.all()[0]).toMatchObject({
      uploadStatus: UploadStatus.Failed,
      summary: "step creation failed"
    });
  });

  it("returns the stored response on an idempotency hit", async () => {
    const context = newUploadServiceContext();
    const input = {
      actor: {
        projectId: "project-1"
      },
      metadata: buildUploadMetadata(),
      files: [buildUploadFile()],
      idempotencyKey: "upload-1"
    };

    const first = await context.service.createRunFromMultipart(input);
    const second = await context.service.createRunFromMultipart(input);

    expect(second).toEqual(first);
    expect(context.previewRuns.all()).toHaveLength(1);
    expect(context.assets.storedInputs).toHaveLength(1);
  });

  it("rejects reused idempotency keys with different payloads", async () => {
    const context = newUploadServiceContext();
    const input = {
      actor: {
        projectId: "project-1"
      },
      metadata: buildUploadMetadata(),
      files: [buildUploadFile()],
      idempotencyKey: "upload-1"
    };

    await context.service.createRunFromMultipart(input);

    await expect(
      context.service.createRunFromMultipart({
        ...input,
        files: [
          buildUploadFile({
            body: Uint8Array.from([1, 2, 3])
          })
        ]
      })
    ).rejects.toThrow(IdempotencyConflictError);
  });
});

describe("PreviewRunUploadService report markdown", () => {
  const reportMarkdown = "| 用例 | 结果 |\n|:--|--:|\n| 登录 | 通过 |";

  it("persists the report markdown on the created run", async () => {
    const context = newUploadServiceContext();

    await context.service.createRunFromMultipart({
      actor: { projectId: "project-1" },
      metadata: buildUploadMetadata({ reportMarkdown }),
      files: [buildUploadFile()]
    });

    expect(context.previewRuns.all()[0]).toMatchObject({ reportMarkdown });
  });

  it("leaves reportMarkdown unset when the upload carries no report", async () => {
    const context = newUploadServiceContext();

    await context.service.createRunFromMultipart({
      actor: { projectId: "project-1" },
      metadata: buildUploadMetadata(),
      files: [buildUploadFile()]
    });

    expect(context.previewRuns.all()[0]?.reportMarkdown).toBeUndefined();
  });

  it("treats a changed report as an idempotency conflict under the same key", async () => {
    const context = newUploadServiceContext();
    const input = {
      actor: { projectId: "project-1" },
      metadata: buildUploadMetadata({ reportMarkdown }),
      files: [buildUploadFile()],
      idempotencyKey: "upload-report-1"
    };

    const first = await context.service.createRunFromMultipart(input);
    const replay = await context.service.createRunFromMultipart(input);

    expect(replay).toEqual(first);
    expect(context.previewRuns.all()).toHaveLength(1);

    await expect(
      context.service.createRunFromMultipart({
        ...input,
        metadata: buildUploadMetadata({ reportMarkdown: `${reportMarkdown}\n| 注册 | 通过 |` })
      })
    ).rejects.toThrow(IdempotencyConflictError);
  });
});

function newUploadServiceContext(): {
  service: PreviewRunUploadService;
  previewRuns: FakePreviewRunRepository;
  idempotency: FakeIdempotencyRepository;
  assets: FakeAssetPort;
  steps: FakePreviewStepPort;
} {
  const previewRuns = new FakePreviewRunRepository();
  const idempotency = new FakeIdempotencyRepository();
  const assets = new FakeAssetPort();
  const steps = new FakePreviewStepPort();
  const requirements = new RequirementService(new FakeRequirementRepository());
  const service = new PreviewRunUploadService({
    previewRuns,
    idempotency,
    requirements,
    assets,
    steps,
    transaction: new NoopTransactionPort(),
    clock: new FixedClock(),
    previewBaseUrl: "https://verify.example.com"
  });

  return {
    service,
    previewRuns,
    idempotency,
    assets,
    steps
  };
}
