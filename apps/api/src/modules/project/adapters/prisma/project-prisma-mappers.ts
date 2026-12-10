import { ProjectRole, type ProjectRole as SharedProjectRole } from "@verify-home/shared";

import type { Project, ProjectMember } from "../../domain/entities.js";

export type PrismaProjectMemberRole = "OWNER" | "DEVELOPER" | "REVIEWER" | "VIEWER";

export interface PrismaProjectRecord {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly description: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface PrismaProjectMemberRecord {
  readonly id: string;
  readonly projectId: string;
  readonly userId: string;
  readonly role: PrismaProjectMemberRole;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

const sharedToPrismaRole = {
  [ProjectRole.Owner]: "OWNER",
  [ProjectRole.Developer]: "DEVELOPER",
  [ProjectRole.Reviewer]: "REVIEWER",
  [ProjectRole.Viewer]: "VIEWER"
} as const satisfies Record<SharedProjectRole, PrismaProjectMemberRole>;

const prismaToSharedRole = {
  OWNER: ProjectRole.Owner,
  DEVELOPER: ProjectRole.Developer,
  REVIEWER: ProjectRole.Reviewer,
  VIEWER: ProjectRole.Viewer
} as const satisfies Record<PrismaProjectMemberRole, SharedProjectRole>;

export function toPrismaProjectMemberRole(role: SharedProjectRole): PrismaProjectMemberRole {
  return sharedToPrismaRole[role];
}

export function fromPrismaProjectMemberRole(role: PrismaProjectMemberRole): SharedProjectRole {
  return prismaToSharedRole[role];
}

export function mapPrismaProject(record: PrismaProjectRecord): Project {
  return {
    id: record.id,
    slug: record.slug,
    name: record.name,
    description: record.description,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt
  };
}

export function mapPrismaProjectMember(record: PrismaProjectMemberRecord): ProjectMember {
  return {
    id: record.id,
    projectId: record.projectId,
    userId: record.userId,
    role: fromPrismaProjectMemberRole(record.role),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt
  };
}
