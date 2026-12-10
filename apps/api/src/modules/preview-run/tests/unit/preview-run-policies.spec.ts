import { describe, expect, it } from "vitest";

import { UploadStatus } from "@verify-home/shared";

import { UploadStatusTransitionError } from "../../domain/errors.js";
import {
  IdempotencyPolicy,
  PreviewRunUrlPolicy,
  UploadStatusPolicy
} from "../../domain/policies.js";
import { buildUploadFile, buildUploadMetadata } from "../builders.js";

describe("PreviewRun policies", () => {
  it("allows upload status to move from created to ready", () => {
    expect(() =>
      UploadStatusPolicy.assertCanTransition(UploadStatus.Created, UploadStatus.Ready)
    ).not.toThrow();
  });

  it("rejects upload status transitions from ready back to failed", () => {
    expect(() =>
      UploadStatusPolicy.assertCanTransition(UploadStatus.Ready, UploadStatus.Failed)
    ).toThrow(UploadStatusTransitionError);
  });

  it("hashes idempotency payloads deterministically", () => {
    const metadata = buildUploadMetadata();
    const file = buildUploadFile();

    expect(IdempotencyPolicy.hashUploadPayload(metadata, [file])).toEqual(
      IdempotencyPolicy.hashUploadPayload(metadata, [file])
    );
    expect(
      IdempotencyPolicy.hashUploadPayload(metadata, [
        buildUploadFile({
          body: Uint8Array.from([1, 2, 3])
        })
      ])
    ).not.toEqual(IdempotencyPolicy.hashUploadPayload(metadata, [file]));
  });

  it("detects idempotency payload conflicts", () => {
    expect(() => IdempotencyPolicy.assertRequestHashMatches("hash-a", "hash-b", "upload-1")).toThrow();
  });

  it("covers reportMarkdown in the idempotency hash", () => {
    const file = buildUploadFile();
    const passed = "| 用例 | 结果 |\n|---|---|\n| 登录 | 通过 |";
    const withoutReport = buildUploadMetadata();
    const withReport = buildUploadMetadata({ reportMarkdown: passed });
    const hash = (metadata: typeof withoutReport) =>
      IdempotencyPolicy.hashUploadPayload(metadata, [file]);

    expect(hash(withReport)).not.toEqual(hash(withoutReport));
    expect(hash(buildUploadMetadata({ reportMarkdown: `${passed}\n| 注册 | 通过 |` }))).not.toEqual(
      hash(withReport)
    );
    // stableStringify 排序键，所以同一份报告换个键序仍是同一个 hash。
    expect(hash({ reportMarkdown: passed, ...withoutReport })).toEqual(hash(withReport));
  });

  it("builds stable preview URLs", () => {
    expect(
      PreviewRunUrlPolicy.build({
        baseUrl: "https://verify.example.com/",
        projectSlug: "verify home",
        requirementKey: "REQ/001",
        runId: "run-1"
      })
    ).toBe("https://verify.example.com/projects/verify%20home/requirements/REQ%2F001/runs/run-1");
  });
});
