import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ReviewCommentInput } from "./review-comment-input";
import { REVIEW_COMMENT_MAX_LENGTH } from "../types";

describe("ReviewCommentInput", () => {
  it("shows remaining length and emits input", () => {
    const onChange = vi.fn();
    render(<ReviewCommentInput value="abc" onChange={onChange} />);

    expect(screen.getByText(`${REVIEW_COMMENT_MAX_LENGTH - 3} 字可用`)).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "new comment" } });

    expect(onChange).toHaveBeenCalledWith("new comment");
  });
});
