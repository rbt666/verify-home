import { describe, expect, it } from "vitest";

import { PreviewRunReportPolicy, type PreviewRunReportAccess } from "../../domain/policies.js";
import type { PreviewRunViewer } from "../../application/services/preview-run-query.service.js";

const cases: ReadonlyArray<{
  readonly name: string;
  readonly viewer: PreviewRunViewer;
  readonly expected: PreviewRunReportAccess;
}> = [
  { name: "session user", viewer: { userId: "user-1" }, expected: "visible" },
  { name: "anonymous read", viewer: { shareLinkId: "anonymous-read" }, expected: "locked" },
  {
    name: "share link token",
    viewer: { shareLinkId: "share-1", projectId: "project-1" },
    expected: "locked"
  },
  { name: "api token", viewer: { tokenId: "token-1", projectId: "project-1" }, expected: "locked" },
  { name: "empty viewer", viewer: {}, expected: "locked" },
  // resolveViewer 目前到不了这个组合，但要把「带 userId 就 visible」的优先级钉死。
  {
    name: "session user also carrying a share link",
    viewer: { userId: "user-1", shareLinkId: "share-1" },
    expected: "visible"
  }
];

describe("PreviewRunReportPolicy", () => {
  for (const testCase of cases) {
    it(`marks the report ${testCase.expected} for a ${testCase.name}`, () => {
      expect(PreviewRunReportPolicy.accessFor(testCase.viewer)).toBe(testCase.expected);
    });
  }
});
