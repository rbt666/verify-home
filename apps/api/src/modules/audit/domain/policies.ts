import type { JsonObject, JsonValue } from "@verify-home/shared";

import {
  AuditActionValues,
  type AuditAction
} from "./entities.js";
import { AuditValidationError } from "./errors.js";

const sensitiveKeyPattern = /(authorization|cookie|password|secret|session|token|tokenHash|apiKey|credential)/iu;
const redactedValue = "[REDACTED]";

export class AuditEventPolicy {
  public static assertValidAction(action: string): asserts action is AuditAction {
    if (!AuditActionValues.includes(action as AuditAction)) {
      throw new AuditValidationError("Audit action is invalid.", [
        {
          field: "action",
          message: "Audit action is invalid.",
          action
        }
      ]);
    }
  }

  public static assertResourceType(resourceType: string): void {
    if (resourceType.trim().length === 0 || resourceType.length > 80) {
      throw new AuditValidationError("Audit resource type is invalid.", [
        {
          field: "resourceType",
          message: "Audit resource type must be 1 to 80 characters."
        }
      ]);
    }
  }
}

export class SensitiveFieldRedactionPolicy {
  public static redact(metadata: JsonObject | undefined): JsonObject | undefined {
    if (metadata === undefined) {
      return undefined;
    }

    return redactObject(metadata);
  }
}

function redactObject(input: JsonObject): JsonObject {
  const output: Record<string, JsonValue> = {};

  Object.entries(input).forEach(([key, value]) => {
    output[key] = sensitiveKeyPattern.test(key) ? redactedValue : redactValue(value);
  });

  return output;
}

function redactValue(value: JsonValue): JsonValue {
  if (Array.isArray(value)) {
    return value.map(redactValue);
  }

  if (value !== null && typeof value === "object") {
    return redactObject(value);
  }

  return value;
}
