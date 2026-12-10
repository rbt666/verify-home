import type { RequirementKey } from "./value-objects.js";

export const RequirementStatus = {
  Active: "active",
  Archived: "archived"
} as const;

export type RequirementStatus = (typeof RequirementStatus)[keyof typeof RequirementStatus];

export const RequirementStatusValues = [
  RequirementStatus.Active,
  RequirementStatus.Archived
] as const satisfies readonly RequirementStatus[];

export type Requirement = Readonly<{
  id: string;
  projectId: string;
  key: RequirementKey;
  title: string;
  description: string | null;
  sourceUrl: string | null;
  status: RequirementStatus;
  createdAt: Date;
  updatedAt: Date;
}>;
