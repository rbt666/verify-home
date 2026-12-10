import { describe, expect, it } from "vitest";

import { previewRunDetailSchema, previewRunListItemSchema } from "./types";

const baseDetail = {
  id: "run-1",
  title: "Login flow preview",
  project: { id: "project-1", slug: "verify-home", name: "Verify Home" },
  requirement: { id: "requirement-1", key: "REQ-001", title: "Login flow" },
  reviewStatus: "pending",
  createdAt: "2026-07-07T01:00:00.000Z",
  steps: []
} as const;

const baseListItem = {
  id: baseDetail.id,
  title: baseDetail.title,
  project: baseDetail.project,
  requirement: baseDetail.requirement,
  reviewStatus: baseDetail.reviewStatus,
  createdAt: baseDetail.createdAt,
  stepCount: 1
};

describe("previewRunDetailSchema", () => {
  it("accepts a visible report carrying the markdown body", () => {
    const parsed = previewRunDetailSchema.parse({
      ...baseDetail,
      report: { status: "visible", markdown: "| 用例 | 结果 |\n|---|---|\n| 登录 | 通过 |" }
    });

    expect(parsed.report).toEqual({
      status: "visible",
      markdown: "| 用例 | 结果 |\n|---|---|\n| 登录 | 通过 |"
    });
  });

  it("accepts a locked report and keeps it bodyless", () => {
    const parsed = previewRunDetailSchema.parse({
      ...baseDetail,
      report: { status: "locked" }
    });

    expect(parsed.report).toEqual({ status: "locked" });
  });

  it("accepts a detail with no report at all", () => {
    expect(previewRunDetailSchema.parse({ ...baseDetail }).report).toBeUndefined();
  });

  it("rejects a report carrying an unexpected sibling key", () => {
    expect(
      previewRunDetailSchema.safeParse({
        ...baseDetail,
        report: { status: "locked", markdown: "| 泄漏 | 正文 |" }
      }).success
    ).toBe(false);
  });

  it("rejects a visible report with an empty body", () => {
    expect(
      previewRunDetailSchema.safeParse({
        ...baseDetail,
        report: { status: "visible", markdown: "" }
      }).success
    ).toBe(false);
  });
});

describe("previewRunListItemSchema", () => {
  // 列表响应永远不带报告正文，而 schema 是 .strict()：漏掉 omit 就会静默长出一个
  // 约定里没有的字段，在「响应数据与约定格式不一致」这类运行时校验上炸开。
  it("accepts a list row without a report", () => {
    expect(previewRunListItemSchema.safeParse({ ...baseListItem }).success).toBe(true);
  });

  it("rejects a list row that smuggles in a report", () => {
    expect(
      previewRunListItemSchema.safeParse({
        ...baseListItem,
        report: { status: "visible", markdown: "| 用例 | 结果 |" }
      }).success
    ).toBe(false);
  });
});
