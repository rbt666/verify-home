import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ShareExpiredState } from "./share-expired-state";
import { ShareInvalidState } from "./share-invalid-state";

describe("share states", () => {
  it("renders expired state", () => {
    render(<ShareExpiredState />);

    expect(screen.getByText("分享链接已过期")).toBeInTheDocument();
  });

  it("renders invalid state", () => {
    render(<ShareInvalidState />);

    expect(screen.getByText("分享链接无效")).toBeInTheDocument();
  });
});
