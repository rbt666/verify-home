import { describe, expect, it } from "vitest";

import { RequirementValidationError } from "../../domain/errors.js";
import { isRequirementKey, parseRequirementKey } from "../../domain/value-objects.js";

describe("RequirementKey", () => {
  it("accepts and normalizes supported keys", () => {
    expect(parseRequirementKey("AUTH-001")).toBe("AUTH-001");
    expect(parseRequirementKey(" auth-001 ")).toBe("AUTH-001");
    expect(parseRequirementKey("APP/LOGIN_2.0")).toBe("APP/LOGIN_2.0");
  });

  it("rejects empty keys", () => {
    expect(() => parseRequirementKey("   ")).toThrow(RequirementValidationError);
  });

  it("rejects overlong keys", () => {
    expect(() => parseRequirementKey("R".repeat(81))).toThrow(RequirementValidationError);
  });

  it("rejects unsupported key shapes", () => {
    expect(isRequirementKey("-AUTH-001")).toBe(false);
    expect(isRequirementKey("AUTH-001-")).toBe(false);
    expect(isRequirementKey("AUTH--001")).toBe(false);
    expect(isRequirementKey("AUTH 001")).toBe(false);
    expect(isRequirementKey("AUTH#001")).toBe(false);
  });
});
