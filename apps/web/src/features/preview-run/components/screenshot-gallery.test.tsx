import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ScreenshotGallery } from "./screenshot-gallery";
import type { PreviewStep } from "../types";

function makeStep(
  id: string,
  index: number,
  title: string,
  originalUrl?: string,
  description?: string
): PreviewStep {
  return {
    id,
    stepIndex: index,
    title,
    ...(description ? { description } : {}),
    screenshot: {
      id: `asset-${id}`,
      url: `https://cdn.example.test/${id}-thumb.webp`,
      ...(originalUrl ? { originalUrl } : {}),
      width: 1440,
      height: 900,
      byteSize: 2048
    }
  };
}

describe("ScreenshotGallery", () => {
  it("renders an empty state when no step has a screenshot", () => {
    const steps: PreviewStep[] = [
      { id: "step-1", stepIndex: 1, title: "无截图步骤" }
    ];

    render(<ScreenshotGallery steps={steps} />);

    expect(screen.getByText("没有截图")).toBeInTheDocument();
  });

  it("stacks every screenshot vertically in step order", () => {
    render(
      <ScreenshotGallery
        steps={[
          makeStep("step-b", 2, "详情页", "https://cdn.example.test/b.png"),
          makeStep("step-a", 1, "首页")
        ]}
      />
    );

    const images = screen.getAllByRole("img");
    expect(images).toHaveLength(2);
    expect(images[0]).toHaveAttribute("alt", "首页");
    expect(images[1]).toHaveAttribute("alt", "详情页");
  });

  it("links each screenshot to its original image", () => {
    render(<ScreenshotGallery steps={[makeStep("step-a", 1, "首页", "https://cdn.example.test/a.png")]} />);

    expect(screen.getByTitle("打开原图")).toHaveAttribute(
      "href",
      "https://cdn.example.test/a.png"
    );
  });

  it("shows the step description before its screenshot", () => {
    render(
      <ScreenshotGallery
        steps={[makeStep("step-a", 1, "首页", undefined, "先检查页面状态，再继续操作。")]}
      />
    );

    const image = screen.getByRole("img", { name: "首页" });
    const figure = image.closest("figure");

    expect(screen.getByText("先检查页面状态，再继续操作。")).toBeInTheDocument();
    expect(figure?.firstElementChild).toHaveTextContent("先检查页面状态，再继续操作。");
  });

  it("falls back to the compressed url when no original is available", () => {
    render(<ScreenshotGallery steps={[makeStep("step-a", 1, "首页")]} />);

    expect(screen.getByTitle("打开原图")).toHaveAttribute(
      "href",
      "https://cdn.example.test/step-a-thumb.webp"
    );
  });

  it("skips steps without screenshots but keeps the others", () => {
    const steps: PreviewStep[] = [
      { id: "step-none", stepIndex: 1, title: "无截图" },
      makeStep("step-a", 2, "首页")
    ];

    render(<ScreenshotGallery steps={steps} />);

    expect(screen.getAllByRole("img")).toHaveLength(1);
    expect(screen.queryByText("无截图")).not.toBeInTheDocument();
  });
});
