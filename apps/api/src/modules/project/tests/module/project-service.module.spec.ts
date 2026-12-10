import { describe, expect, it } from "vitest";

import { ProjectService } from "../../application/project.service.js";
import { ProjectNotFoundError, ProjectSlugAlreadyExistsError } from "../../domain/errors.js";
import { FakeProjectRepository } from "../fakes.js";

describe("ProjectService", () => {
  it("creates a project and queries it by normalized slug", async () => {
    const projects = new FakeProjectRepository();
    const service = new ProjectService(projects);

    const created = await service.createProject({
      slug: " Verify-Home ",
      name: " Verify Home ",
      description: "  Preview acceptance platform  "
    });

    await expect(service.getProjectBySlug("verify-home")).resolves.toMatchObject({
      id: created.id,
      slug: "verify-home",
      name: "Verify Home",
      description: "Preview acceptance platform"
    });
  });

  it("rejects duplicate slugs in module tests through the fake repository", async () => {
    const service = new ProjectService(new FakeProjectRepository());

    await service.createProject({
      slug: "verify-home",
      name: "Verify Home"
    });

    await expect(
      service.createProject({
        slug: "verify-home",
        name: "Duplicate"
      })
    ).rejects.toBeInstanceOf(ProjectSlugAlreadyExistsError);
  });

  it("throws ProjectNotFoundError when slug does not exist", async () => {
    const service = new ProjectService(new FakeProjectRepository());

    await expect(service.getProjectBySlug("missing-project")).rejects.toBeInstanceOf(ProjectNotFoundError);
  });
});
