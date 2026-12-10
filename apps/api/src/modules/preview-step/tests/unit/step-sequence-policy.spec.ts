import { describe, expect, it } from "vitest";

import { StepSequenceError } from "../../domain/errors.js";
import { StepSequencePolicy } from "../../domain/policies.js";

describe("StepSequencePolicy", () => {
  it("accepts stepIndex values that are continuous from 1", () => {
    expect(() =>
      StepSequencePolicy.assertContinuousFromOne([
        {
          stepIndex: 2
        },
        {
          stepIndex: 1
        },
        {
          stepIndex: 3
        }
      ])
    ).not.toThrow();
  });

  it("rejects non-continuous stepIndex values", () => {
    expect(() =>
      StepSequencePolicy.assertContinuousFromOne([
        {
          stepIndex: 1
        },
        {
          stepIndex: 3
        }
      ])
    ).toThrowError(StepSequenceError);

    try {
      StepSequencePolicy.assertContinuousFromOne([
        {
          stepIndex: 1
        },
        {
          stepIndex: 3
        }
      ]);
    } catch (error) {
      expect(error).toMatchObject({
        code: "PREVIEW_STEP_INDEX_NOT_CONTINUOUS",
        details: [
          {
            expectedStepIndex: 2,
            actualStepIndex: 3
          }
        ]
      });
    }
  });

  it("rejects duplicate stepIndex values", () => {
    expect(() =>
      StepSequencePolicy.assertContinuousFromOne([
        {
          stepIndex: 1
        },
        {
          stepIndex: 1
        }
      ])
    ).toThrowError(StepSequenceError);

    try {
      StepSequencePolicy.assertContinuousFromOne([
        {
          stepIndex: 1
        },
        {
          stepIndex: 1
        }
      ]);
    } catch (error) {
      expect(error).toMatchObject({
        code: "PREVIEW_STEP_INDEX_DUPLICATE",
        details: [
          {
            stepIndex: 1
          }
        ]
      });
    }
  });

  it("sorts steps by stepIndex without mutating the input array", () => {
    const originalSteps = [
      {
        stepIndex: 3,
        title: "Submit"
      },
      {
        stepIndex: 1,
        title: "Open"
      },
      {
        stepIndex: 2,
        title: "Fill"
      }
    ] as const;

    const sortedSteps = StepSequencePolicy.sortByStepIndex(originalSteps);

    expect(sortedSteps.map((step) => step.stepIndex)).toEqual([1, 2, 3]);
    expect(originalSteps.map((step) => step.stepIndex)).toEqual([3, 1, 2]);
  });
});
