import type { Requirement, RequirementStatus } from "../domain/entities.js";
import type { RequirementKey } from "../domain/value-objects.js";

export type UpsertRequirementInput = Readonly<{
  key: string;
  title?: string | null;
  description?: string | null;
  sourceUrl?: string | null;
}>;

export type CreateRequirementRecord = Readonly<{
  projectId: string;
  key: RequirementKey;
  title: string;
  description: string | null;
  sourceUrl: string | null;
  status: RequirementStatus;
}>;

export type UpdateRequirementRecord = {
  title?: string;
  description?: string | null;
  sourceUrl?: string | null;
  status?: RequirementStatus;
};

export interface RequirementRepository {
  findByProjectAndKey(projectId: string, key: RequirementKey): Promise<Requirement | null>;
  create(input: CreateRequirementRecord): Promise<Requirement>;
  update(id: string, input: UpdateRequirementRecord): Promise<Requirement>;
}

export interface RequirementReadPort {
  getRequirement(projectId: string, key: string): Promise<Requirement | null>;
}

export interface RequirementWritePort {
  upsertRequirement(projectId: string, input: UpsertRequirementInput): Promise<Requirement>;
  archiveRequirement(projectId: string, key: string): Promise<Requirement>;
}
