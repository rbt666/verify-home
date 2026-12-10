import { ProjectRole } from "@verify-home/shared";

export type ProjectPermission = "viewProject" | "review" | "manageToken";

const projectPermissionMatrix = {
  [ProjectRole.Owner]: {
    viewProject: true,
    review: true,
    manageToken: true
  },
  [ProjectRole.Developer]: {
    viewProject: true,
    review: true,
    manageToken: false
  },
  [ProjectRole.Reviewer]: {
    viewProject: true,
    review: true,
    manageToken: false
  },
  [ProjectRole.Viewer]: {
    viewProject: true,
    review: false,
    manageToken: false
  }
} as const satisfies Record<ProjectRole, Record<ProjectPermission, boolean>>;

export class ProjectPermissionPolicy {
  static canViewProject(role: ProjectRole): boolean {
    return projectPermissionMatrix[role].viewProject;
  }

  static canReview(role: ProjectRole): boolean {
    return projectPermissionMatrix[role].review;
  }

  static canManageToken(role: ProjectRole): boolean {
    return projectPermissionMatrix[role].manageToken;
  }

  static can(role: ProjectRole, permission: ProjectPermission): boolean {
    return projectPermissionMatrix[role][permission];
  }
}

export const ProjectPermissionMatrix = projectPermissionMatrix;
