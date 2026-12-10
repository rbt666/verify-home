import type { AddProjectMemberInput, CreateProjectInput, Project, ProjectMember } from "../domain/entities.js";

export interface ProjectRepository {
  findById(projectId: string): Promise<Project | null>;
  findBySlug(slug: string): Promise<Project | null>;
  create(input: CreateProjectInput): Promise<Project>;
}

export interface ProjectMemberRepository {
  findByProjectAndUser(projectId: string, userId: string): Promise<ProjectMember | null>;
  addMember(input: AddProjectMemberInput): Promise<ProjectMember>;
}
