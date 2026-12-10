import { describe, expect, it } from "vitest";

import { RequirementStatus } from "../../domain/entities.js";
import { ArchivedRequirementError } from "../../domain/errors.js";
import { assertRequirementCanBeUpserted } from "../../domain/policies.js";
import { buildRequirement } from "../builders.js";

describe("archived requirement policy", () => {
  it("allows active requirements to be upserted", () => {
    expect(() =>
      assertRequirementCanBeUpserted(
        buildRequirement({
          status: RequirementStatus.Active
        })
      )
    ).not.toThrow();
  });

  it("prevents archived requirements from being upserted", () => {
    expect(() =>
      assertRequirementCanBeUpserted(
        buildRequirement({
          status: RequirementStatus.Archived
        })
      )
    ).toThrow(ArchivedRequirementError);
  });
});
