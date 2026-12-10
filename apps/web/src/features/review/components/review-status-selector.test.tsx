import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ReviewStatusSelector } from "./review-status-selector";

describe("ReviewStatusSelector", () => {
  it("emits selected status", () => {
    const onChange = vi.fn();
    render(<ReviewStatusSelector value="pending" onChange={onChange} />);

    fireEvent.change(screen.getByRole("combobox"), { target: { value: "needs_changes" } });

    expect(onChange).toHaveBeenCalledWith("needs_changes");
  });

  it("can be disabled for viewers", () => {
    render(<ReviewStatusSelector value="pending" disabled onChange={() => undefined} />);

    expect(screen.getByRole("combobox")).toBeDisabled();
  });
});
