import { RequirementValidationError } from "./errors.js";

declare const requirementKeyBrand: unique symbol;

export type RequirementKey = string & {
  readonly [requirementKeyBrand]: true;
};

export const REQUIREMENT_KEY_MAX_LENGTH = 80;
const REQUIREMENT_KEY_PATTERN = /^[A-Z0-9]+(?:[._/-][A-Z0-9]+)*$/;

export function parseRequirementKey(value: string): RequirementKey {
  const key = value.trim().toUpperCase();

  if (key.length === 0) {
    throw new RequirementValidationError("key", "Requirement key is required.");
  }

  if (key.length > REQUIREMENT_KEY_MAX_LENGTH) {
    throw new RequirementValidationError(
      "key",
      `Requirement key must be at most ${REQUIREMENT_KEY_MAX_LENGTH} characters.`
    );
  }

  if (!REQUIREMENT_KEY_PATTERN.test(key)) {
    throw new RequirementValidationError(
      "key",
      "Requirement key may contain letters, numbers, and -, _, ., / separators."
    );
  }

  return key as RequirementKey;
}

export function isRequirementKey(value: string): boolean {
  try {
    parseRequirementKey(value);
    return true;
  } catch {
    return false;
  }
}
