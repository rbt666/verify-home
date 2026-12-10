import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { LatestReviewSummary } from "./latest-review-summary";

describe("LatestReviewSummary", () => {
  it("renders empty summary", () => {
    render(<LatestReviewSummary review={null} />);

    expect(screen.getByText("暂无验收记录。")).toBeInTheDocument();
  });

  it("renders review status and comment", () => {
    render(
      <LatestReviewSummary
        review={{
          id: "review-1",
          runId: "run-1",
          reviewerUserId: "user-1",
          status: "approved",
          comment: "looks good",
          createdAt: "2026-07-07T01:02:03.000Z"
        }}
      />
    );

    expect(screen.getByText("通过")).toBeInTheDocument();
    expect(screen.getByText("looks good")).toBeInTheDocument();
  });
});
