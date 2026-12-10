export const ApiTokenScope = {
  WebPreviewWrite: "web-preview:write",
  PreviewWrite: "preview:write",
  PreviewRead: "preview:read",
  ProjectRead: "project:read",
  ChecklistWrite: "checklist:write",
  ChecklistRead: "checklist:read"
} as const;

export type ApiTokenScope = (typeof ApiTokenScope)[keyof typeof ApiTokenScope];

export const ApiTokenScopeValues = [
  ApiTokenScope.WebPreviewWrite,
  ApiTokenScope.PreviewWrite,
  ApiTokenScope.PreviewRead,
  ApiTokenScope.ProjectRead,
  ApiTokenScope.ChecklistWrite,
  ApiTokenScope.ChecklistRead
] as const satisfies readonly ApiTokenScope[];
