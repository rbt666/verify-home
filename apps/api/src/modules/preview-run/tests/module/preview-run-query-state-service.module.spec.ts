import { describe, expect, it } from "vitest";

import { ReviewStatus, UploadStatus } from "@verify-home/shared";

import {
  PreviewRunQueryService,
  type PreviewRunViewer
} from "../../application/services/preview-run-query.service.js";
import { PreviewRunStateService } from "../../application/services/preview-run-state.service.js";
import { UploadStatusTransitionError } from "../../domain/errors.js";
import {
  FakeAssetPort,
  FakePreviewRunRepository,
  FakePreviewStepPort,
  FakeProjectPermissionPort,
  FixedClock,
  buildExistingPreviewRun
} from "../fakes.js";
import { buildUploadFile } from "../builders.js";

describe("PreviewRunQueryService", () => {
  it("returns run details with steps, assets, and signed URLs after permission check", async () => {
    const context = await newQueryContext();

    const detail = await context.query.getRunDetail({
      runId: "run-1",
      viewer: {
        userId: "user-1"
      }
    });

    expect(context.permissions.viewAssertions).toEqual([
      {
        userId: "user-1",
        projectId: "project-1"
      }
    ]);
    expect(detail.run.id).toBe("run-1");
    expect(detail.assets).toHaveLength(1);
    expect(detail.steps).toHaveLength(1);
    expect(detail.steps[0]?.signedUrl).toMatchObject({
      assetId: "asset-1",
      url: "https://assets.example.test/asset-1"
    });
  });

  it("lists runs for a project using normalized pagination", async () => {
    const context = await newQueryContext();
    await context.previewRuns.create(
      buildExistingPreviewRun({
        id: "run-2",
        runNo: 2,
        projectId: "project-1",
        requirementId: "requirement-1",
        reviewStatus: ReviewStatus.Approved,
        createdAt: new Date("2026-07-07T02:00:00.000Z"),
        updatedAt: new Date("2026-07-07T02:00:00.000Z")
      })
    );

    const result = await context.query.listRuns({
      projectId: "project-1",
      reviewStatus: ReviewStatus.Pending,
      pagination: {
        pageSize: 10
      },
      viewer: {
        tokenId: "token-1",
        projectId: "project-1"
      }
    });

    expect(result.data.map((run) => run.id)).toEqual(["run-1"]);
    expect(result.pageInfo).toMatchObject({
      page: 1,
      pageSize: 10,
      total: 1,
      hasNextPage: false
    });
  });
});

describe("PreviewRunQueryService report gating", () => {
  const reportMarkdown = "| 用例 | 结果 |\n|:--|--:|\n| 登录 | 通过 |";

  it("shows the report body to a session user and strips it off the run", async () => {
    const context = await newQueryContext(reportMarkdown);

    const detail = await context.query.getRunDetail({
      runId: "run-1",
      viewer: { userId: "user-1" }
    });

    expect(detail.report).toEqual({ status: "visible", markdown: reportMarkdown });
    // 防泄漏：正文只可能出现在 report 里，run 上必须已经被剥掉。
    expect(detail.run.reportMarkdown).toBeUndefined();
  });

  const lockedViewers: ReadonlyArray<{ readonly name: string; readonly viewer: PreviewRunViewer }> =
    [
      { name: "anonymous read", viewer: { shareLinkId: "anonymous-read" } },
      { name: "share link token", viewer: { shareLinkId: "share-1", projectId: "project-1" } },
      { name: "api token", viewer: { tokenId: "token-1", projectId: "project-1" } }
    ];

  for (const lockedViewer of lockedViewers) {
    it(`locks the report body for a ${lockedViewer.name}`, async () => {
      const context = await newQueryContext(reportMarkdown);

      const detail = await context.query.getRunDetail({
        runId: "run-1",
        viewer: lockedViewer.viewer
      });

      expect(detail.report).toEqual({ status: "locked" });
      expect(detail.run.reportMarkdown).toBeUndefined();
      expect(JSON.stringify(detail)).not.toContain("登录");
    });
  }

  it("omits the report entirely when the run carries none", async () => {
    const context = await newQueryContext();

    for (const viewer of [{ userId: "user-1" }, ...lockedViewers.map((item) => item.viewer)]) {
      const detail = await context.query.getRunDetail({ runId: "run-1", viewer });

      expect(detail.report).toBeUndefined();
      expect("report" in detail).toBe(false);
    }
  });
});

describe("PreviewRunStateService", () => {
  it("marks a created run ready", async () => {
    const previewRuns = new FakePreviewRunRepository();
    await previewRuns.create(buildExistingPreviewRun({ id: "run-1" }));
    const service = new PreviewRunStateService({
      previewRuns,
      clock: new FixedClock(new Date("2026-07-07T03:00:00.000Z"))
    });

    const updated = await service.markReady("run-1");

    expect(updated).toMatchObject({
      uploadStatus: UploadStatus.Ready,
      updatedAt: new Date("2026-07-07T03:00:00.000Z")
    });
  });

  it("rejects invalid state transitions", async () => {
    const previewRuns = new FakePreviewRunRepository();
    await previewRuns.create(
      buildExistingPreviewRun({
        id: "run-1",
        uploadStatus: UploadStatus.Ready
      })
    );
    const service = new PreviewRunStateService({
      previewRuns,
      clock: new FixedClock()
    });

    await expect(service.markFailed("run-1", "late failure")).rejects.toThrow(
      UploadStatusTransitionError
    );
  });
});

async function newQueryContext(reportMarkdown?: string): Promise<{
  previewRuns: FakePreviewRunRepository;
  assets: FakeAssetPort;
  steps: FakePreviewStepPort;
  permissions: FakeProjectPermissionPort;
  query: PreviewRunQueryService;
}> {
  const previewRuns = new FakePreviewRunRepository();
  const assets = new FakeAssetPort();
  const steps = new FakePreviewStepPort();
  const permissions = new FakeProjectPermissionPort();
  await previewRuns.create(
    buildExistingPreviewRun({
      id: "run-1",
      projectId: "project-1",
      requirementId: "requirement-1",
      uploadStatus: UploadStatus.Ready,
      ...(reportMarkdown !== undefined ? { reportMarkdown } : {})
    })
  );
  const asset = await assets.storeScreenshot({
    projectId: "project-1",
    owner: { kind: "preview-step", runId: "run-1", stepIndex: 1 },
    originalFilename: "step-1.png",
    contentType: "image/png",
    body: buildUploadFile().body
  });
  await steps.createSteps("run-1", [
    {
      stepIndex: 1,
      title: "Open login page",
      screenshotAssetId: asset.asset.id
    }
  ]);

  return {
    previewRuns,
    assets,
    steps,
    permissions,
    query: new PreviewRunQueryService({
      previewRuns,
      steps,
      assets,
      permissions
    })
  };
}
