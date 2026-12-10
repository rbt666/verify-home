"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

export interface NavigableStep {
  readonly id: string;
  readonly stepIndex: number;
}

export function useStepNavigation<TStep extends NavigableStep>(steps: readonly TStep[]) {
  const orderedSteps = useMemo(
    () => [...steps].sort((a, b) => a.stepIndex - b.stepIndex),
    [steps]
  );
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (orderedSteps.length === 0) {
      setActiveIndex(0);
      return;
    }
    setActiveIndex((current) => Math.min(current, orderedSteps.length - 1));
  }, [orderedSteps.length]);

  const setActiveStepId = useCallback(
    (stepId: string) => {
      const nextIndex = orderedSteps.findIndex((step) => step.id === stepId);
      if (nextIndex >= 0) {
        setActiveIndex(nextIndex);
      }
    },
    [orderedSteps]
  );

  const previous = useCallback(() => {
    setActiveIndex((current) => Math.max(0, current - 1));
  }, []);

  const next = useCallback(() => {
    setActiveIndex((current) => Math.min(orderedSteps.length - 1, current + 1));
  }, [orderedSteps.length]);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        previous();
      }
      if (event.key === "ArrowRight") {
        next();
      }
    },
    [next, previous]
  );

  return {
    orderedSteps,
    activeIndex,
    activeStep: orderedSteps[activeIndex],
    canGoPrevious: activeIndex > 0,
    canGoNext: activeIndex < orderedSteps.length - 1,
    setActiveStepId,
    previous,
    next,
    handleKeyDown
  };
}
