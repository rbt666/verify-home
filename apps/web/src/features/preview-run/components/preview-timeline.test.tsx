import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PreviewTimeline } from "./preview-timeline";
import type { PreviewStep } from "../types";

const steps: PreviewStep[] = [
  {
    id: "step-1",
    stepIndex: 1,
    title: "打开登录页",
    action: "navigate"
  },
  {
    id: "step-2",
    stepIndex: 2,
    title: "输入账号",
    action: "type"
  }
];

describe("PreviewTimeline", () => {
  it("renders steps and emits selection", () => {
    const onSelectStep = vi.fn();
    render(
      <PreviewTimeline steps={steps} activeStepId="step-1" onSelectStep={onSelectStep} />
    );

    fireEvent.click(screen.getByRole("button", { name: /输入账号/ }));

    expect(onSelectStep).toHaveBeenCalledWith("step-2");
  });
});
