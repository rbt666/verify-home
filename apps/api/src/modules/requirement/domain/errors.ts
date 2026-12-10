export class RequirementError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class RequirementValidationError extends RequirementError {
  constructor(
    readonly field: string,
    message: string
  ) {
    super(message);
  }
}

export class RequirementNotFoundError extends RequirementError {
  constructor(
    readonly projectId: string,
    readonly key: string
  ) {
    super(`Requirement ${key} was not found in project ${projectId}.`);
  }
}

export class ArchivedRequirementError extends RequirementError {
  constructor(
    readonly projectId: string,
    readonly key: string
  ) {
    super(`Requirement ${key} in project ${projectId} is archived.`);
  }
}
