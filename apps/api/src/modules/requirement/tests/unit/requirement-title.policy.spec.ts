import { describe, expect, it } from "vitest";

import { RequirementValidationError } from "../../domain/errors.js";
import { resolveRequirementTitle } from "../../domain/policies.js";
import { parseRequirementKey } from "../../domain/value-objects.js";

describe("resolveRequirementTitle", () => {
  it("uses a trimmed title when provided", () => {
    expect(
      resolveRequirementTitle({
        key: parseRequirementKey("REQ-001"),
        title: "  Login flow  "
      })
    ).toBe("Login flow");
  });

  it("defaults to the requirement key when title is missing or blank", () => {
    const key = parseRequirementKey("REQ-001");

    expect(resolveRequirementTitle({ key })).toBe("REQ-001");
    expect(resolveRequirementTitle({ key, title: null })).toBe("REQ-001");
    expect(resolveRequirementTitle({ key, title: "   " })).toBe("REQ-001");
  });

  it("rejects titles that do not fit the database column", () => {
    expect(() =>
      resolveRequirementTitle({
        key: parseRequirementKey("REQ-001"),
        title: "T".repeat(256)
      })
    ).toThrow(RequirementValidationError);
  });
});
