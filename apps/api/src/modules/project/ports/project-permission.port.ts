export interface ProjectPermissionPort {
  assertCanViewProject(userId: string, projectId: string): Promise<void>;
  assertCanReview(userId: string, projectId: string): Promise<void>;
  assertCanManageToken(userId: string, projectId: string): Promise<void>;
}
