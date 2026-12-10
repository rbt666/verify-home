import { describe, expect, it } from "vitest";

import { capabilitiesForRole, mergeCapabilities } from "./capabilities";

describe("preview capabilities", () => {
  it("maps reviewer permissions", () => {
    expect(capabilitiesForRole("reviewer")).toEqual({
      canViewPreview: true,
      canSubmitReview: true,
      canCreateShareLink: false
    });
  });

  it("returns empty capabilities without a role", () => {
    expect(capabilitiesForRole(undefined).canViewPreview).toBe(false);
  });

  it("merges capability sources", () => {
    expect(
      mergeCapabilities(capabilitiesForRole("viewer"), capabilitiesForRole("developer"))
    ).toEqual({
      canViewPreview: true,
      canSubmitReview: false,
      canCreateShareLink: true
    });
  });
});
