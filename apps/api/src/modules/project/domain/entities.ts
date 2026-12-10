import type { ProjectRole } from "@verify-home/shared";

export interface Project {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly description: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface ProjectMember {
  readonly id: string;
  readonly projectId: string;
  readonly userId: string;
  readonly role: ProjectRole;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CreateProjectInput {
  readonly slug: string;
  readonly name: string;
  readonly description?: string | null;
}

export interface AddProjectMemberInput {
  readonly projectId: string;
  readonly userId: string;
  readonly role: ProjectRole;
}
