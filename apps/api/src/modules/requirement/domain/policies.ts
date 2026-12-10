import { RequirementStatus, type Requirement } from "./entities.js";
import { ArchivedRequirementError, RequirementValidationError } from "./errors.js";
import type { RequirementKey } from "./value-objects.js";

export const REQUIREMENT_TITLE_MAX_LENGTH = 255;

export function resolveRequirementTitle(input: {
  key: RequirementKey;
  title?: string | null;
}): string {
  const title = input.title?.trim() ?? "";
  const resolvedTitle = title.length > 0 ? title : input.key;

  if (resolvedTitle.length > REQUIREMENT_TITLE_MAX_LENGTH) {
    throw new RequirementValidationError(
      "title",
      `Requirement title must be at most ${REQUIREMENT_TITLE_MAX_LENGTH} characters.`
    );
  }

  return resolvedTitle;
}

export function assertRequirementCanBeUpserted(requirement: Requirement): void {
  if (requirement.status === RequirementStatus.Archived) {
    throw new ArchivedRequirementError(requirement.projectId, requirement.key);
  }
}
