import type { IncomingMessage, ServerResponse } from "node:http";

import { ApiErrorCode } from "@verify-home/shared";

import type { ApiServices } from "./composition.js";
import type { ApiRuntimeConfig } from "./config.js";
import { HttpError, getHeader, readJsonBody, sendJson, sendNoContent } from "./http-utils.js";
import { serializeAgentAccess } from "./workspace-routes.js";

export const SESSION_COOKIE = "verify_home_session";

/**
 * 把登录会话翻译成下游统一使用的 `X-User-Id`。
 *
 * 客户端自带的 `X-User-Id` 默认一律丢弃，否则任何人加一个 header 就能冒充验收人；
 * 只有显式声明前置代理可信时才采用。
 */
export async function resolveRequestUser(
  config: ApiRuntimeConfig,
  services: ApiServices,
  request: IncomingMessage
): Promise<void> {
  if (config.trustUserHeader) {
    return;
  }
  delete request.headers["x-user-id"];

  const token = readSessionToken(request);
  if (token === undefined) {
    return;
  }
  const userId = await services.sessionService.resolveUserId(token);
  if (userId === undefined) {
    return;
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    assertSameOrigin(request);
  }
  request.headers["x-user-id"] = userId;
}

export async function handleAuthRoute(
  config: ApiRuntimeConfig,
  services: ApiServices,
  request: IncomingMessage,
  response: ServerResponse,
  requestId: string | undefined,
  pathname: string
): Promise<void> {
  const route = `${request.method ?? "GET"} ${pathname.slice("/api/v1/auth/".length)}`;
  response.setHeader("Cache-Control", "no-store");

  if (route === "GET session") {
    const userId = getHeader(request, "x-user-id");
    const user =
      userId === undefined
        ? null
        : await services.prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, email: true, displayName: true }
          });
    const setupRequired = !config.trustUserHeader && (await services.setupService.isRequired());
    sendJson(response, 200, { setupRequired, user, managed: !config.trustUserHeader }, requestId);
    return;
  }

  // 由前置代理负责认证时，内置账号整体停用，避免两套身份并存。
  if (config.trustUserHeader) {
    throw notFound();
  }

  if (route === "POST login") {
    assertSameOrigin(request);
    const body = await readBody(request);
    const session = await services.sessionService.login(text(body, "email"), text(body, "password"));
    setSessionCookie(config, response, session.token, session.expiresAt);
    sendNoContent(response, requestId);
    return;
  }

  if (route === "POST setup") {
    assertSameOrigin(request);
    const body = await readBody(request);
    const result = await services.setupService.complete({
      code: text(body, "code"),
      email: text(body, "email"),
      password: text(body, "password"),
      projectName: text(body, "projectName"),
      projectSlug: text(body, "projectSlug")
    });
    const session = await services.sessionService.createSession(result.userId);
    setSessionCookie(config, response, session.token, session.expiresAt);
    sendJson(
      response,
      201,
      serializeAgentAccess(config, result.project, result.apiToken),
      requestId
    );
    return;
  }

  if (route === "POST logout") {
    const token = readSessionToken(request);
    if (token !== undefined) {
      await services.sessionService.logout(token);
    }
    setSessionCookie(config, response, "", new Date(0));
    sendNoContent(response, requestId);
    return;
  }

  throw notFound();
}

function readSessionToken(request: IncomingMessage): string | undefined {
  for (const part of (request.headers.cookie ?? "").split(";")) {
    const [name, value] = part.trim().split("=", 2);
    if (name === SESSION_COOKIE && value) {
      return value;
    }
  }
  return undefined;
}

function setSessionCookie(
  config: ApiRuntimeConfig,
  response: ServerResponse,
  token: string,
  expiresAt: Date
): void {
  const secure = config.publicWebBaseUrl.startsWith("https://") ? "; Secure" : "";
  response.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Expires=${expiresAt.toUTCString()}${secure}`
  );
}

/** SameSite=Lax 已经挡住跨站请求；这里再挡住同一主域下其他子域发起的请求。 */
function assertSameOrigin(request: IncomingMessage): void {
  const site = getHeader(request, "sec-fetch-site");
  if (site === "cross-site" || site === "same-site") {
    throw new HttpError({
      status: 403,
      code: ApiErrorCode.Forbidden,
      message: "Cross-origin requests are not allowed"
    });
  }
}

async function readBody(request: IncomingMessage): Promise<Record<string, unknown>> {
  const body = await readJsonBody(request, 16 * 1024);
  return body !== null && typeof body === "object" ? (body as Record<string, unknown>) : {};
}

function text(body: Record<string, unknown>, name: string): string {
  const value = body[name];
  if (typeof value !== "string" || value.length === 0) {
    throw new HttpError({
      status: 400,
      code: ApiErrorCode.ValidationError,
      message: `${name} is required`
    });
  }
  return value;
}

function notFound(): HttpError {
  return new HttpError({
    status: 404,
    code: ApiErrorCode.NotFound,
    message: "Route was not found"
  });
}
