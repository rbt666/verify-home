import { ProjectRole } from "@verify-home/shared";
import { describe, expect, it } from "vitest";

import { ProjectPermissionPolicy } from "../../domain/policies.js";

describe("ProjectPermissionPolicy", () => {
  it("allows every project role to view the project", () => {
    expect(ProjectPermissionPolicy.canViewProject(ProjectRole.Owner)).toBe(true);
    expect(ProjectPermissionPolicy.canViewProject(ProjectRole.Developer)).toBe(true);
    expect(ProjectPermissionPolicy.canViewProject(ProjectRole.Reviewer)).toBe(true);
    expect(ProjectPermissionPolicy.canViewProject(ProjectRole.Viewer)).toBe(true);
  });

  it("allows owner, developer, and reviewer to review", () => {
    expect(ProjectPermissionPolicy.canReview(ProjectRole.Owner)).toBe(true);
    expect(ProjectPermissionPolicy.canReview(ProjectRole.Developer)).toBe(true);
    expect(ProjectPermissionPolicy.canReview(ProjectRole.Reviewer)).toBe(true);
    expect(ProjectPermissionPolicy.canReview(ProjectRole.Viewer)).toBe(false);
  });

  it("allows only owner to manage API tokens", () => {
    expect(ProjectPermissionPolicy.canManageToken(ProjectRole.Owner)).toBe(true);
    expect(ProjectPermissionPolicy.canManageToken(ProjectRole.Developer)).toBe(false);
    expect(ProjectPermissionPolicy.canManageToken(ProjectRole.Reviewer)).toBe(false);
    expect(ProjectPermissionPolicy.canManageToken(ProjectRole.Viewer)).toBe(false);
  });
});
