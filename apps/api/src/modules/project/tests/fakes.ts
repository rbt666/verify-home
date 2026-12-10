import type { AddProjectMemberInput, CreateProjectInput, Project, ProjectMember } from "../domain/entities.js";
import { ProjectSlugAlreadyExistsError } from "../domain/errors.js";
import type { ProjectMemberRepository, ProjectRepository } from "../ports/repositories.js";

export class FakeProjectRepository implements ProjectRepository {
  private readonly projectsById = new Map<string, Project>();
  private readonly projectIdsBySlug = new Map<string, string>();
  private nextId = 1;

  async findById(projectId: string): Promise<Project | null> {
    return copyProject(this.projectsById.get(projectId) ?? null);
  }

  async findBySlug(slug: string): Promise<Project | null> {
    const projectId = this.projectIdsBySlug.get(slug);
    if (!projectId) {
      return null;
    }

    return this.findById(projectId);
  }

  async create(input: CreateProjectInput): Promise<Project> {
    if (this.projectIdsBySlug.has(input.slug)) {
      throw new ProjectSlugAlreadyExistsError(input.slug);
    }

    const now = new Date();
    const project: Project = {
      id: `project-${this.nextId++}`,
      slug: input.slug,
      name: input.name,
      description: input.description ?? null,
      createdAt: now,
      updatedAt: now
    };

    this.seed(project);
    return copyProject(project);
  }

  seed(project: Project): void {
    this.projectsById.set(project.id, copyProject(project));
    this.projectIdsBySlug.set(project.slug, project.id);
  }
}

export class FakeProjectMemberRepository implements ProjectMemberRepository {
  private readonly membersByProjectAndUser = new Map<string, ProjectMember>();
  private nextId = 1;

  async findByProjectAndUser(projectId: string, userId: string): Promise<ProjectMember | null> {
    return copyProjectMember(this.membersByProjectAndUser.get(memberKey(projectId, userId)) ?? null);
  }

  async addMember(input: AddProjectMemberInput): Promise<ProjectMember> {
    const key = memberKey(input.projectId, input.userId);
    const existing = this.membersByProjectAndUser.get(key);
    const now = new Date();
    const member: ProjectMember = {
      id: existing?.id ?? `project-member-${this.nextId++}`,
      projectId: input.projectId,
      userId: input.userId,
      role: input.role,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now
    };

    this.membersByProjectAndUser.set(key, copyProjectMember(member));
    return copyProjectMember(member);
  }

  seed(member: ProjectMember): void {
    this.membersByProjectAndUser.set(memberKey(member.projectId, member.userId), copyProjectMember(member));
  }
}

export function buildProject(overrides: Partial<Project> = {}): Project {
  const now = new Date("2026-07-07T00:00:00.000Z");

  return {
    id: "project-1",
    slug: "verify-home",
    name: "Verify Home",
    description: null,
    createdAt: now,
    updatedAt: now,
    ...overrides
  };
}

export function buildProjectMember(overrides: Partial<ProjectMember> = {}): ProjectMember {
  const now = new Date("2026-07-07T00:00:00.000Z");

  return {
    id: "project-member-1",
    projectId: "project-1",
    userId: "user-1",
    role: "owner",
    createdAt: now,
    updatedAt: now,
    ...overrides
  };
}

function memberKey(projectId: string, userId: string): string {
  return `${projectId}:${userId}`;
}

function copyProject(project: Project): Project;
function copyProject(project: Project | null): Project | null;
function copyProject(project: Project | null): Project | null {
  if (!project) {
    return null;
  }

  return {
    ...project,
    createdAt: new Date(project.createdAt),
    updatedAt: new Date(project.updatedAt)
  };
}

function copyProjectMember(member: ProjectMember): ProjectMember;
function copyProjectMember(member: ProjectMember | null): ProjectMember | null;
function copyProjectMember(member: ProjectMember | null): ProjectMember | null {
  if (!member) {
    return null;
  }

  return {
    ...member,
    createdAt: new Date(member.createdAt),
    updatedAt: new Date(member.updatedAt)
  };
}
