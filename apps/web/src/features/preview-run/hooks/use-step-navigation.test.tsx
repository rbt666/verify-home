import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useStepNavigation } from "./use-step-navigation";

const steps = [
  { id: "step-2", stepIndex: 2 },
  { id: "step-1", stepIndex: 1 },
  { id: "step-3", stepIndex: 3 }
] as const;

describe("useStepNavigation", () => {
  it("orders steps and moves through boundaries", () => {
    const { result } = renderHook(() => useStepNavigation(steps));

    expect(result.current.orderedSteps.map((step) => step.id)).toEqual([
      "step-1",
      "step-2",
      "step-3"
    ]);
    expect(result.current.activeStep?.id).toBe("step-1");

    act(() => result.current.next());
    expect(result.current.activeStep?.id).toBe("step-2");

    act(() => result.current.next());
    act(() => result.current.next());
    expect(result.current.activeStep?.id).toBe("step-3");

    act(() => result.current.previous());
    expect(result.current.activeStep?.id).toBe("step-2");
  });

  it("selects by step id", () => {
    const { result } = renderHook(() => useStepNavigation(steps));

    act(() => result.current.setActiveStepId("step-3"));

    expect(result.current.activeStep?.id).toBe("step-3");
  });
});
