import { describe, expect, it } from "vitest";

import type { PreviewRunReportView } from "../modules/preview-run/application/services/index.js";
import { buildExistingPreviewRun } from "../modules/preview-run/tests/fakes.js";
import { serializePreviewRunDetail } from "./serializers.js";

const REPORT = "| 用例 | 结果 |\n|:--|--:|\n| 登录 | 通过 |";

describe("serializePreviewRunDetail", () => {
  it("emits the report body for a visible report and never a reportMarkdown key", async () => {
    const serialized = await serializeDetail({ status: "visible", markdown: REPORT });

    expect(serialized.report).toEqual({ status: "visible", markdown: REPORT });
    expect(JSON.stringify(serialized)).not.toContain("reportMarkdown");
  });

  it("emits only the status for a locked report", async () => {
    const serialized = await serializeDetail({ status: "locked" });

    expect(serialized.report).toEqual({ status: "locked" });
    expect(JSON.stringify(serialized)).not.toContain("登录");
  });

  it("omits the report key entirely when the run carries no report", async () => {
    const serialized = await serializeDetail(undefined);

    expect("report" in serialized).toBe(false);
  });
});

async function serializeDetail(
  report: PreviewRunReportView | undefined
): Promise<Record<string, unknown>> {
  // run 故意保留 reportMarkdown：证明序列化层即使拿到正文也不会把它发出去。
  const detail = {
    run: buildExistingPreviewRun({ reportMarkdown: REPORT }),
    steps: [],
    assets: [],
    ...(report !== undefined ? { report } : {})
  };

  return serializePreviewRunDetail(stubPrisma(), detail as never);
}

function stubPrisma(): never {
  return {
    project: {
      findUnique: async () => ({ id: "project-1", slug: "verify-home", name: "Verify Home" })
    },
    requirement: {
      findUnique: async () => ({
        id: "requirement-1",
        key: "REQ-001",
        title: "Login flow",
        sourceUrl: null
      })
    }
  } as never;
}
