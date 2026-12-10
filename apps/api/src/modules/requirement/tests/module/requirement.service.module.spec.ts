import { describe, expect, it } from "vitest";

import { RequirementService } from "../../application/requirement.service.js";
import { RequirementStatus } from "../../domain/entities.js";
import { ArchivedRequirementError, RequirementNotFoundError } from "../../domain/errors.js";
import { buildRequirement } from "../builders.js";
import { FakeRequirementRepository } from "../fakes.js";

describe("RequirementService", () => {
  it("upserts a new requirement with a normalized key and default title", async () => {
    const repository = new FakeRequirementRepository();
    const service = new RequirementService(repository);

    const requirement = await service.upsertRequirement("project-1", {
      key: " auth-001 "
    });

    expect(requirement).toMatchObject({
      projectId: "project-1",
      key: "AUTH-001",
      title: "AUTH-001",
      description: null,
      sourceUrl: null,
      status: RequirementStatus.Active
    });
  });

  it("updates an existing active requirement when fields are provided", async () => {
    const repository = new FakeRequirementRepository([
      buildRequirement({
        projectId: "project-1",
        title: "Old title",
        sourceUrl: null
      })
    ]);
    const service = new RequirementService(repository);

    const requirement = await service.upsertRequirement("project-1", {
      key: "REQ-001",
      title: "  New title  ",
      description: "  Updated description  ",
      sourceUrl: "https://tracker.example.com/REQ-001"
    });

    expect(requirement).toMatchObject({
      title: "New title",
      description: "Updated description",
      sourceUrl: "https://tracker.example.com/REQ-001",
      status: RequirementStatus.Active
    });
  });

  it("keeps existing fields when optional upsert fields are omitted", async () => {
    const repository = new FakeRequirementRepository([
      buildRequirement({
        projectId: "project-1",
        title: "Keep me",
        description: "Existing description",
        sourceUrl: "https://tracker.example.com/REQ-001"
      })
    ]);
    const service = new RequirementService(repository);

    const requirement = await service.upsertRequirement("project-1", {
      key: "REQ-001"
    });

    expect(requirement).toMatchObject({
      title: "Keep me",
      description: "Existing description",
      sourceUrl: "https://tracker.example.com/REQ-001"
    });
  });

  it("gets requirements by project id and normalized key", async () => {
    const repository = new FakeRequirementRepository([
      buildRequirement({
        projectId: "project-1"
      })
    ]);
    const service = new RequirementService(repository);

    await expect(service.getRequirement("project-1", " req-001 ")).resolves.toMatchObject({
      key: "REQ-001"
    });
    await expect(service.getRequirement("project-1", "REQ-404")).resolves.toBeNull();
  });

  it("archives an active requirement", async () => {
    const repository = new FakeRequirementRepository([
      buildRequirement({
        projectId: "project-1",
        status: RequirementStatus.Active
      })
    ]);
    const service = new RequirementService(repository);

    const requirement = await service.archiveRequirement("project-1", "REQ-001");

    expect(requirement.status).toBe(RequirementStatus.Archived);
  });

  it("returns archived requirements from getRequirement", async () => {
    const repository = new FakeRequirementRepository([
      buildRequirement({
        projectId: "project-1",
        status: RequirementStatus.Archived
      })
    ]);
    const service = new RequirementService(repository);

    await expect(service.getRequirement("project-1", "REQ-001")).resolves.toMatchObject({
      status: RequirementStatus.Archived
    });
  });

  it("treats archiveRequirement as idempotent for already archived requirements", async () => {
    const archivedRequirement = buildRequirement({
      projectId: "project-1",
      status: RequirementStatus.Archived
    });
    const repository = new FakeRequirementRepository([archivedRequirement]);
    const service = new RequirementService(repository);

    const requirement = await service.archiveRequirement("project-1", "REQ-001");

    expect(requirement).toMatchObject({
      id: archivedRequirement.id,
      status: RequirementStatus.Archived
    });
  });

  it("rejects upserts for archived requirements", async () => {
    const repository = new FakeRequirementRepository([
      buildRequirement({
        projectId: "project-1",
        status: RequirementStatus.Archived,
        title: "Archived title"
      })
    ]);
    const service = new RequirementService(repository);

    await expect(
      service.upsertRequirement("project-1", {
        key: "REQ-001",
        title: "Should not update"
      })
    ).rejects.toThrow(ArchivedRequirementError);

    await expect(service.getRequirement("project-1", "REQ-001")).resolves.toMatchObject({
      title: "Archived title",
      status: RequirementStatus.Archived
    });
  });

  it("throws when archiving a missing requirement", async () => {
    const service = new RequirementService(new FakeRequirementRepository());

    await expect(service.archiveRequirement("project-1", "REQ-404")).rejects.toThrow(
      RequirementNotFoundError
    );
  });
});
