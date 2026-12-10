import { describe, expect, it } from "vitest";

import {
  AuditAction,
  AuditActionValues
} from "../../domain/entities.js";
import { AuditValidationError } from "../../domain/errors.js";
import {
  AuditEventPolicy,
  SensitiveFieldRedactionPolicy
} from "../../domain/policies.js";

describe("Audit policies", () => {
  it("keeps core audit actions stable", () => {
    expect(AuditActionValues).toEqual([
      AuditAction.ApiTokenCreated,
      AuditAction.ApiTokenRevoked,
      AuditAction.PreviewRunUploaded,
      AuditAction.PreviewRunDeleted,
      AuditAction.ReviewStatusSet,
      AuditAction.ShareLinkCreated
    ]);
  });

  it("rejects invalid action and resource type", () => {
    expect(() => AuditEventPolicy.assertValidAction("unknown.action")).toThrow(AuditValidationError);
    expect(() => AuditEventPolicy.assertResourceType("")).toThrow(AuditValidationError);
  });

  it("redacts sensitive metadata recursively", () => {
    expect(
      SensitiveFieldRedactionPolicy.redact({
        token: "plain-token",
        nested: {
          password: "secret-password",
          visible: "ok"
        },
        headers: [
          {
            authorization: "Bearer secret"
          }
        ]
      })
    ).toEqual({
      token: "[REDACTED]",
      nested: {
        password: "[REDACTED]",
        visible: "ok"
      },
      headers: [
        {
          authorization: "[REDACTED]"
        }
      ]
    });
  });
});
