import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ScreenshotViewer } from "./screenshot-viewer";
import type { PreviewStep } from "../types";

describe("ScreenshotViewer", () => {
  it("renders an empty state without a step", () => {
    render(<ScreenshotViewer step={undefined} />);

    expect(screen.getByText("暂无步骤")).toBeInTheDocument();
  });

  it("renders screenshot and original link", () => {
    const step: PreviewStep = {
      id: "step-1",
      stepIndex: 1,
      title: "首页",
      screenshot: {
        id: "asset-1",
        url: "https://cdn.example.test/a.png",
        width: 1440,
        height: 900,
        byteSize: 2048
      }
    };

    render(<ScreenshotViewer step={step} />);

    expect(screen.getByRole("img", { name: "首页" })).toHaveAttribute(
      "src",
      "https://cdn.example.test/a.png"
    );
    expect(screen.getByRole("link", { name: "打开原图" })).toHaveAttribute(
      "href",
      "https://cdn.example.test/a.png"
    );
  });

  it("shows the compressed image but links to the original when both are provided", () => {
    const step: PreviewStep = {
      id: "step-1",
      stepIndex: 1,
      title: "首页",
      screenshot: {
        id: "asset-1",
        url: "https://cdn.example.test/a-thumb.webp",
        originalUrl: "https://cdn.example.test/a.png",
        width: 1440,
        height: 900,
        byteSize: 2048
      }
    };

    render(<ScreenshotViewer step={step} />);

    expect(screen.getByRole("img", { name: "首页" })).toHaveAttribute(
      "src",
      "https://cdn.example.test/a-thumb.webp"
    );
    expect(screen.getByRole("link", { name: "打开原图" })).toHaveAttribute(
      "href",
      "https://cdn.example.test/a.png"
    );
  });

  it("shows the step description before the screenshot", () => {
    const { container } = render(
      <ScreenshotViewer
        step={{
          id: "step-1",
          stepIndex: 1,
          title: "首页",
          description: "先检查页面状态，再继续操作。",
          screenshot: {
            id: "asset-1",
            url: "https://cdn.example.test/a.png",
            width: 1440,
            height: 900,
            byteSize: 2048
          }
        }}
      />
    );

    const section = container.querySelector("section");
    expect(screen.getByText("先检查页面状态，再继续操作。")).toBeInTheDocument();
    expect(section?.firstElementChild).toHaveTextContent("先检查页面状态，再继续操作。");
  });
});
