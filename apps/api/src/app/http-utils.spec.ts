import type { ServerResponse } from "node:http";

import { describe, expect, it } from "vitest";

import { ChecklistVersionConflictError } from "../modules/checklist/domain/errors.js";
import { ApiTokenScopeMissingError } from "../modules/auth/domain/errors.js";
import {
  IdempotencyConflictError,
  PreviewRunForbiddenError
} from "../modules/preview-run/domain/errors.js";
import { ShareLinkExpiredError } from "../modules/share-link/domain/errors.js";
import { sendError } from "./http-utils.js";

describe("sendError", () => {
  it("serializes checklist version conflicts as HTTP 409 with the current version", () => {
    const response = new FakeServerResponse();

    sendError(
      response as unknown as ServerResponse,
      new ChecklistVersionConflictError("item-1", 7),
      "request-1"
    );

    expect(response.statusCode).toBe(409);
    expect(response.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(JSON.parse(response.body)).toEqual({
      error: {
        code: "CONFLICT",
        message: "Checklist item result was modified by someone else.",
        details: [
          {
            field: "version",
            message: "Result version is stale.",
            itemId: "item-1",
            currentVersion: 7
          }
        ],
        requestId: "request-1"
      }
    });
  });

  it("serializes a missing checklist token scope as HTTP 403", () => {
    const response = new FakeServerResponse();

    sendError(
      response as unknown as ServerResponse,
      new ApiTokenScopeMissingError(["checklist:write"])
    );

    expect(response.statusCode).toBe(403);
    expect(JSON.parse(response.body)).toEqual({
      error: {
        code: "FORBIDDEN",
        message: "API token is missing required scope: checklist:write."
      }
    });
  });
});

/**
 * preview-run / share-link / audit / review 把错误码放在 `apiErrorCode` 上（checklist 用 `code`）。
 * readDomainError 只读 `code` 的那段时间里，这四个模块的领域错误一律掉进 500 分支：
 * 幂等冲突返回 500 INTERNAL_ERROR，而不是第三方上传契约里写的 409 IDEMPOTENCY_CONFLICT。
 */
describe("sendError with the apiErrorCode convention", () => {
  it("serializes a preview-run idempotency conflict as HTTP 409", () => {
    const response = new FakeServerResponse();

    sendError(
      response as unknown as ServerResponse,
      new IdempotencyConflictError("upload-key-1"),
      "request-2"
    );

    expect(response.statusCode).toBe(409);
    expect(JSON.parse(response.body)).toEqual({
      error: {
        code: "IDEMPOTENCY_CONFLICT",
        message: "Idempotency key was already used with a different payload.",
        details: [
          {
            field: "idempotencyKey",
            message: "Idempotency key was already used with a different payload.",
            key: "upload-key-1"
          }
        ],
        requestId: "request-2"
      }
    });
  });

  it("serializes a preview-run permission failure as HTTP 403", () => {
    const response = new FakeServerResponse();

    sendError(response as unknown as ServerResponse, new PreviewRunForbiddenError());

    expect(response.statusCode).toBe(403);
    expect(JSON.parse(response.body).error.code).toBe("FORBIDDEN");
  });

  it("serializes an expired share link as HTTP 401", () => {
    const response = new FakeServerResponse();

    sendError(response as unknown as ServerResponse, new ShareLinkExpiredError());

    expect(response.statusCode).toBe(401);
    expect(JSON.parse(response.body).error.code).toBe("SHARE_LINK_EXPIRED");
  });
});

class FakeServerResponse {
  public statusCode = 0;
  public body = "";
  public readonly headers = new Map<string, string>();

  public setHeader(name: string, value: string): void {
    this.headers.set(name.toLowerCase(), value);
  }

  public end(body = ""): void {
    this.body = body;
  }
}
