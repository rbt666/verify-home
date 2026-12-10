import { ProjectRole } from "@verify-home/shared";
import { describe, expect, it } from "vitest";

import { ProjectMemberService } from "../../application/project-member.service.js";
import { ProjectPermissionService } from "../../application/project-permission.service.js";
import { ProjectNotFoundError } from "../../domain/errors.js";
import { FakeProjectMemberRepository, FakeProjectRepository, buildProject } from "../fakes.js";

describe("ProjectMemberService", () => {
  it("adds a member with the requested shared role", async () => {
    const projects = new FakeProjectRepository();
    const members = new FakeProjectMemberRepository();
    const project = buildProject();
    projects.seed(project);

    const service = new ProjectMemberService(projects, members);

    const member = await service.addMember(project.id, "user-1", ProjectRole.Reviewer);

    expect(member).toMatchObject({
      projectId: project.id,
      userId: "user-1",
      role: ProjectRole.Reviewer
    });
    await expect(new ProjectPermissionService(members).assertCanReview("user-1", project.id)).resolves.toBeUndefined();
  });

  it("updates the role when adding an existing project member", async () => {
    const projects = new FakeProjectRepository();
    const members = new FakeProjectMemberRepository();
    const project = buildProject();
    projects.seed(project);

    const service = new ProjectMemberService(projects, members);

    const first = await service.addMember(project.id, "user-1", ProjectRole.Viewer);
    const second = await service.addMember(project.id, "user-1", ProjectRole.Developer);

    expect(second.id).toBe(first.id);
    expect(second.role).toBe(ProjectRole.Developer);
    await expect(new ProjectPermissionService(members).assertCanReview("user-1", project.id)).resolves.toBeUndefined();
  });

  it("throws ProjectNotFoundError when adding a member to a missing project", async () => {
    const service = new ProjectMemberService(new FakeProjectRepository(), new FakeProjectMemberRepository());

    await expect(service.addMember("missing-project", "user-1", ProjectRole.Viewer)).rejects.toBeInstanceOf(
      ProjectNotFoundError
    );
  });
});
