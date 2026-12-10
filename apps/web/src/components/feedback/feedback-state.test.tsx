import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { EmptyState } from "./empty-state";
import { ErrorState } from "./error-state";
import { ForbiddenState } from "./forbidden-state";
import { LoadingState } from "./loading-state";
import { ApiError } from "../../lib/api-client/errors";
import { ApiErrorCode } from "@verify-home/shared";

describe("feedback states", () => {
  it("renders loading state", () => {
    render(<LoadingState message="读取中" />);

    expect(screen.getByText("加载中")).toBeInTheDocument();
    expect(screen.getByText("读取中")).toBeInTheDocument();
    expect(screen.getByLabelText("加载中")).toBeInTheDocument();
  });

  it("renders forbidden state", () => {
    render(<ForbiddenState />);

    expect(screen.getByText("没有访问权限")).toBeInTheDocument();
  });

  it("renders empty state", () => {
    render(<EmptyState title="没有记录" message="换个筛选条件" />);

    expect(screen.getByText("没有记录")).toBeInTheDocument();
    expect(screen.getByText("换个筛选条件")).toBeInTheDocument();
  });

  it("renders structured errors", () => {
    render(
      <ErrorState
        error={
          new ApiError({
            code: ApiErrorCode.Forbidden,
            message: "permission denied",
            status: 403,
            requestId: "req_test"
          })
        }
      />
    );

    expect(screen.getByRole("alert")).toHaveTextContent("FORBIDDEN");
    expect(screen.getByRole("alert")).toHaveTextContent("req_test");
  });
});
