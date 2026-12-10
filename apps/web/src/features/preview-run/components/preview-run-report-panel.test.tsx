import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PreviewRunReportPanel } from "./preview-run-report-panel";

const MARKDOWN = "| 用例 | 结果 |\n|:--|--:|\n| 登录 | 通过 |";

describe("PreviewRunReportPanel", () => {
  it("renders nothing at all when the run carries no report", () => {
    const { container } = render(<PreviewRunReportPanel report={undefined} />);

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText("实现报告")).toBeNull();
  });

  it("shows a login call to action instead of the body when the report is locked", () => {
    const { container } = render(<PreviewRunReportPanel report={{ status: "locked" }} />);

    expect(screen.getByRole("heading", { name: "实现报告" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "登录后查看" })).toHaveAttribute(
      "href",
      "/login?next=%2F"
    );
    expect(container.querySelector("table")).toBeNull();
  });

  it("renders the markdown body when the report is visible", async () => {
    render(<PreviewRunReportPanel report={{ status: "visible", markdown: MARKDOWN }} />);

    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "用例" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "通过" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "登录后查看" })).toBeNull();
  });
});
