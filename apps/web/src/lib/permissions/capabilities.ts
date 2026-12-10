import type { ProjectRole } from "@verify-home/shared";

export interface PreviewCapabilities {
  readonly canViewPreview: boolean;
  readonly canSubmitReview: boolean;
  readonly canCreateShareLink: boolean;
}

const ROLE_CAPABILITIES: Readonly<Record<ProjectRole, PreviewCapabilities>> = {
  owner: {
    canViewPreview: true,
    canSubmitReview: true,
    canCreateShareLink: true
  },
  developer: {
    canViewPreview: true,
    canSubmitReview: false,
    canCreateShareLink: true
  },
  reviewer: {
    canViewPreview: true,
    canSubmitReview: true,
    canCreateShareLink: false
  },
  viewer: {
    canViewPreview: true,
    canSubmitReview: false,
    canCreateShareLink: false
  }
};

export function capabilitiesForRole(role: ProjectRole | undefined): PreviewCapabilities {
  if (role === undefined) {
    return {
      canViewPreview: false,
      canSubmitReview: false,
      canCreateShareLink: false
    };
  }
  return ROLE_CAPABILITIES[role];
}

export function mergeCapabilities(
  ...capabilities: readonly PreviewCapabilities[]
): PreviewCapabilities {
  return {
    canViewPreview: capabilities.some((item) => item.canViewPreview),
    canSubmitReview: capabilities.some((item) => item.canSubmitReview),
    canCreateShareLink: capabilities.some((item) => item.canCreateShareLink)
  };
}
