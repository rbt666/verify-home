import { ProjectPermissionDeniedError } from "../domain/errors.js";
import { ProjectPermissionPolicy, type ProjectPermission } from "../domain/policies.js";
import type { ProjectPermissionPort } from "../ports/project-permission.port.js";
import type { ProjectMemberRepository } from "../ports/repositories.js";

export class ProjectPermissionService implements ProjectPermissionPort {
  constructor(private readonly members: ProjectMemberRepository) {}

  async assertCanViewProject(userId: string, projectId: string): Promise<void> {
    await this.assertPermission(userId, projectId, "viewProject");
  }

  async assertCanReview(userId: string, projectId: string): Promise<void> {
    await this.assertPermission(userId, projectId, "review");
  }

  async assertCanManageToken(userId: string, projectId: string): Promise<void> {
    await this.assertPermission(userId, projectId, "manageToken");
  }

  private async assertPermission(userId: string, projectId: string, permission: ProjectPermission): Promise<void> {
    const member = await this.members.findByProjectAndUser(projectId, userId);

    if (!member || !ProjectPermissionPolicy.can(member.role, permission)) {
      throw new ProjectPermissionDeniedError(
        `User ${userId} does not have ${permission} permission for project ${projectId}`
      );
    }
  }
}
