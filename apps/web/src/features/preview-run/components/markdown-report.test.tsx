import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { MarkdownReport } from "./markdown-report";

const ALIGNED_TABLE = ["| 左 | 中 | 右 | 默认 |", "|:--|:-:|--:|---|", "| a | b | c | d |"].join(
  "\n"
);

function renderMarkdown(markdown: string): HTMLElement {
  return render(<MarkdownReport markdown={markdown} />).container;
}

describe("MarkdownReport", () => {
  it("renders a GFM pipe table as a real table", () => {
    renderMarkdown(ALIGNED_TABLE);

    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getAllByRole("columnheader")).toHaveLength(4);
    expect(screen.getAllByRole("cell")).toHaveLength(4);
    expect(screen.getByRole("columnheader", { name: "左" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "d" })).toBeInTheDocument();
  });

  // 对齐在 hast 上是 `align` 属性（默认 sanitize 白名单放行），inline style 是
  // hast-util-to-jsx-runtime 在 sanitize 之后合成的。这条钉住「对齐确实抵达 DOM」：
  // remark-gfm 掉线、align 被 sanitize 吃掉、或 tableCellAlignToStyle 被关都会红。
  it("keeps column alignment through sanitization", () => {
    renderMarkdown(ALIGNED_TABLE);

    const [left, center, right, none] = screen.getAllByRole("columnheader");
    expect(left?.getAttribute("style")).toContain("text-align: left");
    expect(center?.getAttribute("style")).toContain("text-align: center");
    expect(right?.getAttribute("style")).toContain("text-align: right");
    expect(none?.getAttribute("style")).toBeNull();
  });

  it("renders a 200 row table", () => {
    const rows = Array.from({ length: 200 }, (_, index) => `| 用例 ${index} | 通过 |`);
    renderMarkdown(["| 用例 | 结果 |", "|---|---|", ...rows].join("\n"));

    expect(screen.getAllByRole("cell")).toHaveLength(400);
    expect(screen.getByRole("cell", { name: "用例 199" })).toBeInTheDocument();
  });

  it("drops raw <script> instead of executing or escaping it into the DOM", () => {
    const container = renderMarkdown("before\n\n<script>alert(1)</script>\n\nafter");

    expect(container.querySelector("script")).toBeNull();
    expect(container.innerHTML).not.toMatch(/<script/i);
    expect(container.textContent).not.toContain("alert(1)");
    expect(container.textContent).toContain("before");
    expect(container.textContent).toContain("after");
  });

  it("drops a raw img carrying an onerror handler", () => {
    const container = renderMarkdown('<img src=x onerror="alert(1)">');

    expect(container.innerHTML).not.toContain("onerror");
    expect(container.querySelector("img")).toBeNull();
  });

  it("never lets a javascript: URL reach an anchor href", () => {
    const container = renderMarkdown("[点我](javascript:alert(1))");

    const link = container.querySelector("a");
    expect(link).not.toBeNull();
    expect(link?.getAttribute("href") ?? "").not.toContain("javascript");
    expect(link?.getAttribute("href") ?? "").toBe("");
    expect(container.textContent).toContain("点我");
  });

  it("never lets a javascript: URL reach an image src", () => {
    const container = renderMarkdown("![图](javascript:alert(1))");

    const image = container.querySelector("img");
    expect(image?.getAttribute("src") ?? "").not.toContain("javascript");
    expect(image?.getAttribute("src") ?? "").toBe("");
    expect(image?.getAttribute("alt")).toBe("图");
  });

  it("keeps a safe https href and opens it without leaking the opener", () => {
    renderMarkdown("[外链](https://example.com)");

    const link = screen.getByRole("link", { name: "外链" });
    expect(link).toHaveAttribute("href", "https://example.com");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
    expect(link.getAttribute("rel")).toContain("noreferrer");
  });

  it("leaves report images without a referrer so reviewers are not exposed to third parties", () => {
    const container = renderMarkdown("![截图](https://cdn.example.test/shot.png)");

    const image = container.querySelector("img");
    expect(image).toHaveAttribute("src", "https://cdn.example.test/shot.png");
    expect(image).toHaveAttribute("referrerPolicy", "no-referrer");
    expect(image).toHaveAttribute("loading", "lazy");
  });

  it("does not turn a raw HTML anchor into a clickable link", () => {
    const container = renderMarkdown('<a href="https://evil.example">x</a>');

    expect(container.querySelector("a")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
    expect(container.textContent).toContain("x");
  });

  it("renders a task list without choking", () => {
    renderMarkdown("- [ ] 待办\n- [x] 已完成");

    expect(screen.getByText("待办", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("已完成", { exact: false })).toBeInTheDocument();
  });

  it("renders headings, lists, quotes, and fenced code", () => {
    const container = renderMarkdown(
      [
        "## 结论",
        "",
        "- 第一项",
        "  - 嵌套项",
        "",
        "> 注意",
        "",
        "```ts",
        "const ok = true;",
        "```",
        "",
        "行内 `code` 与 **加粗**。"
      ].join("\n")
    );

    expect(screen.getByRole("heading", { level: 2, name: "结论" })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(container.querySelector("blockquote")).not.toBeNull();
    expect(container.querySelector("pre code")).not.toBeNull();
    expect(screen.getByText("加粗")).toBeInTheDocument();
  });
});
