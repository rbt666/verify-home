import { ApiErrorCode } from "@verify-home/shared";

export abstract class ProjectDomainError extends Error {
  abstract readonly code: ApiErrorCode;

  protected constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class ProjectValidationError extends ProjectDomainError {
  readonly code = ApiErrorCode.ValidationError;

  constructor(message: string) {
    super(message);
  }
}

export class ProjectNotFoundError extends ProjectDomainError {
  readonly code = ApiErrorCode.ProjectNotFound;

  constructor(message = "Project not found") {
    super(message);
  }
}

export class ProjectSlugAlreadyExistsError extends ProjectDomainError {
  readonly code = ApiErrorCode.ValidationError;

  constructor(slug: string) {
    super(`Project slug already exists: ${slug}`);
  }
}

export class ProjectPermissionDeniedError extends ProjectDomainError {
  readonly code = ApiErrorCode.Forbidden;

  constructor(message = "Project permission denied") {
    super(message);
  }
}
