import type { AddProjectMemberInput, ProjectMember } from "../domain/entities.js";
import { ProjectNotFoundError } from "../domain/errors.js";
import { assertProjectRole } from "../domain/value-objects.js";
import type { ProjectMemberRepository, ProjectRepository } from "../ports/repositories.js";

export class ProjectMemberService {
  constructor(
    private readonly projects: ProjectRepository,
    private readonly members: ProjectMemberRepository
  ) {}

  async addMember(projectId: string, userId: string, role: AddProjectMemberInput["role"]): Promise<ProjectMember> {
    assertProjectRole(role);

    const project = await this.projects.findById(projectId);
    if (!project) {
      throw new ProjectNotFoundError(`Project not found for id: ${projectId}`);
    }

    return this.members.addMember({
      projectId,
      userId,
      role
    });
  }
}
