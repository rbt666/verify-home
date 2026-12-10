import { ProjectRoleValues, type ProjectRole } from "@verify-home/shared";

import { ProjectValidationError } from "./errors.js";

const projectSlugPattern = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/;

export function normalizeProjectSlug(slug: string): string {
  const normalized = slug.trim().toLowerCase();

  if (!projectSlugPattern.test(normalized)) {
    throw new ProjectValidationError(
      "Project slug must be 1-80 characters and contain only lowercase letters, numbers, and hyphens"
    );
  }

  return normalized;
}

export function normalizeProjectName(name: string): string {
  const normalized = name.trim();

  if (normalized.length < 1 || normalized.length > 160) {
    throw new ProjectValidationError("Project name must be 1-160 characters");
  }

  return normalized;
}

export function normalizeProjectDescription(description: string | null | undefined): string | null {
  if (description === undefined || description === null) {
    return null;
  }

  const normalized = description.trim();
  return normalized.length > 0 ? normalized : null;
}

export function assertProjectRole(role: ProjectRole): void {
  if (!ProjectRoleValues.includes(role)) {
    throw new ProjectValidationError(`Unsupported project role: ${role}`);
  }
}
