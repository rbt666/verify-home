import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ChecklistList, type ChecklistSummary } from "./checklist-inbox";

const checklist = (overrides: Partial<ChecklistSummary>): ChecklistSummary => ({
  slug: "release",
  title: "发布验收",
  submittedAt: null,
  updatedAt: "2026-01-01T00:00:00.000Z",
  requirementKey: "REL-1",
  project: { slug: "demo", name: "演示" },
  counts: { pending: 2, passed: 1, failed: 0, skipped: 0 },
  ...overrides
});

describe("ChecklistList", () => {
  it("separates open checklists from handed-back ones", () => {
    render(
      <ChecklistList checklists={[checklist({}), checklist({
        slug: "old", title: "旧的", submittedAt: "2026-01-02T00:00:00.000Z",
        counts: { pending: 0, passed: 0, failed: 1, skipped: 0 }
      })]} />
    );
    const open = within(screen.getByRole("region", { name: "待验收" })).getByRole("link");
    expect(open).toHaveAttribute("href", "/projects/demo/checklists/release");
    expect(open).toHaveTextContent("2 项待检查，1 项通过");
    expect(within(screen.getByRole("region", { name: "已交回" })).getByRole("link")).toHaveTextContent("1 项未通过");
  });

  it("points new users to agent setup", () => {
    render(<ChecklistList checklists={[]} />);
    expect(screen.getByRole("link", { name: "接入 Agent" })).toHaveAttribute("href", "/agent-access");
  });
});
