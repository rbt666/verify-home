import { RequirementStatus } from "../domain/entities.js";
import { RequirementNotFoundError, RequirementValidationError } from "../domain/errors.js";
import {
  assertRequirementCanBeUpserted,
  resolveRequirementTitle
} from "../domain/policies.js";
import { parseRequirementKey } from "../domain/value-objects.js";
import type {
  RequirementReadPort,
  RequirementRepository,
  RequirementWritePort,
  UpdateRequirementRecord,
  UpsertRequirementInput
} from "../ports/repositories.js";

export class RequirementService implements RequirementReadPort, RequirementWritePort {
  constructor(private readonly repository: RequirementRepository) {}

  async getRequirement(projectId: string, key: string) {
    assertProjectId(projectId);

    return this.repository.findByProjectAndKey(projectId, parseRequirementKey(key));
  }

  async upsertRequirement(projectId: string, input: UpsertRequirementInput) {
    assertProjectId(projectId);

    const key = parseRequirementKey(input.key);
    const existing = await this.repository.findByProjectAndKey(projectId, key);

    if (!existing) {
      return this.repository.create({
        projectId,
        key,
        title:
          input.title === undefined
            ? resolveRequirementTitle({ key })
            : resolveRequirementTitle({ key, title: input.title }),
        description: normalizeNullableText(input.description),
        sourceUrl: normalizeSourceUrl(input.sourceUrl),
        status: RequirementStatus.Active
      });
    }

    assertRequirementCanBeUpserted(existing);

    const update: UpdateRequirementRecord = {};

    if (input.title !== undefined) {
      update.title = resolveRequirementTitle({ key, title: input.title });
    }

    if (input.description !== undefined) {
      update.description = normalizeNullableText(input.description);
    }

    if (input.sourceUrl !== undefined) {
      update.sourceUrl = normalizeSourceUrl(input.sourceUrl);
    }

    if (Object.keys(update).length === 0) {
      return existing;
    }

    return this.repository.update(existing.id, update);
  }

  async archiveRequirement(projectId: string, keyInput: string) {
    assertProjectId(projectId);

    const key = parseRequirementKey(keyInput);
    const requirement = await this.repository.findByProjectAndKey(projectId, key);

    if (!requirement) {
      throw new RequirementNotFoundError(projectId, key);
    }

    if (requirement.status === RequirementStatus.Archived) {
      return requirement;
    }

    return this.repository.update(requirement.id, {
      status: RequirementStatus.Archived
    });
  }
}

function assertProjectId(projectId: string): void {
  if (projectId.trim().length === 0) {
    throw new RequirementValidationError("projectId", "Project id is required.");
  }
}

function normalizeNullableText(value: string | null | undefined): string | null {
  const text = value?.trim() ?? "";
  return text.length > 0 ? text : null;
}

function normalizeSourceUrl(value: string | null | undefined): string | null {
  const sourceUrl = normalizeNullableText(value);

  if (sourceUrl === null) {
    return null;
  }

  let parsedUrl: URL;

  try {
    parsedUrl = new URL(sourceUrl);
  } catch {
    throw new RequirementValidationError("sourceUrl", "Requirement source URL must be a valid URL.");
  }

  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    throw new RequirementValidationError(
      "sourceUrl",
      "Requirement source URL must use http or https."
    );
  }

  return sourceUrl;
}
