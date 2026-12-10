import { RequirementStatus, type Requirement } from "../domain/entities.js";
import { parseRequirementKey } from "../domain/value-objects.js";

export function buildRequirement(overrides: Partial<Requirement> = {}): Requirement {
  const now = new Date("2026-07-07T00:00:00.000Z");
  const key = overrides.key ?? parseRequirementKey("REQ-001");

  return {
    id: overrides.id ?? "requirement-1",
    projectId: overrides.projectId ?? "project-1",
    key,
    title: overrides.title ?? key,
    description: overrides.description ?? null,
    sourceUrl: overrides.sourceUrl ?? null,
    status: overrides.status ?? RequirementStatus.Active,
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now
  };
}
