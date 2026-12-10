import { ProjectRole } from "@verify-home/shared";
import { describe, expect, it } from "vitest";

import { ProjectPermissionService } from "../../application/project-permission.service.js";
import { ProjectPermissionDeniedError } from "../../domain/errors.js";
import { FakeProjectMemberRepository, buildProjectMember } from "../fakes.js";

describe("ProjectPermissionService", () => {
  it("allows project members to view a project", async () => {
    const members = new FakeProjectMemberRepository();
    members.seed(buildProjectMember({ projectId: "project-1", userId: "viewer-1", role: ProjectRole.Viewer }));

    await expect(new ProjectPermissionService(members).assertCanViewProject("viewer-1", "project-1")).resolves.toBeUndefined();
  });

  it("denies project view to non-members", async () => {
    const service = new ProjectPermissionService(new FakeProjectMemberRepository());

    await expect(service.assertCanViewProject("user-1", "project-1")).rejects.toBeInstanceOf(
      ProjectPermissionDeniedError
    );
  });

  it("denies review to viewer members", async () => {
    const members = new FakeProjectMemberRepository();
    members.seed(buildProjectMember({ projectId: "project-1", userId: "viewer-1", role: ProjectRole.Viewer }));
    const service = new ProjectPermissionService(members);

    await expect(service.assertCanReview("viewer-1", "project-1")).rejects.toBeInstanceOf(
      ProjectPermissionDeniedError
    );
  });

  it("denies token management to non-owner members", async () => {
    const members = new FakeProjectMemberRepository();
    members.seed(buildProjectMember({ projectId: "project-1", userId: "developer-1", role: ProjectRole.Developer }));
    members.seed(buildProjectMember({ id: "member-2", projectId: "project-1", userId: "reviewer-1", role: ProjectRole.Reviewer }));
    const service = new ProjectPermissionService(members);

    await expect(service.assertCanManageToken("developer-1", "project-1")).rejects.toBeInstanceOf(
      ProjectPermissionDeniedError
    );
    await expect(service.assertCanManageToken("reviewer-1", "project-1")).rejects.toBeInstanceOf(
      ProjectPermissionDeniedError
    );
  });

  it("allows only owner members to manage tokens", async () => {
    const members = new FakeProjectMemberRepository();
    members.seed(buildProjectMember({ projectId: "project-1", userId: "owner-1", role: ProjectRole.Owner }));

    await expect(new ProjectPermissionService(members).assertCanManageToken("owner-1", "project-1")).resolves.toBeUndefined();
  });
});
