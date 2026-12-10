import type { IncomingMessage, ServerResponse } from "node:http";

import { ApiErrorCode, ApiTokenScope, ChecklistItemResultStatus } from "@verify-home/shared";

import { normalizeProjectSlug } from "../modules/project/domain/value-objects.js";
import type { ApiServices } from "./composition.js";
import type { ApiRuntimeConfig } from "./config.js";
import { HttpError, getHeader, readJsonBody, sendJson, sendNoContent } from "./http-utils.js";

const MAX_LISTED_CHECKLISTS = 100;

/** Agent 一把 token 就能用全部推送能力，不需要用户理解 scope。 */
export const AGENT_TOKEN_SCOPES = [
  ApiTokenScope.PreviewWrite,
  ApiTokenScope.PreviewRead,
  ApiTokenScope.ProjectRead,
  ApiTokenScope.ChecklistWrite,
  ApiTokenScope.ChecklistRead,
  ApiTokenScope.WebPreviewWrite
] as const;

/** 网页上拼出 Agent 安装命令所需的全部信息。token 只在创建时返回这一次。 */
export function serializeAgentAccess(
  config: ApiRuntimeConfig,
  project: { readonly slug: string; readonly name: string },
  apiToken: string
) {
  return {
    project: { slug: project.slug, name: project.name },
    apiToken,
    apiBaseUrl: config.publicApiBaseUrl,
    webBaseUrl: config.publicWebBaseUrl
  };
}

/** 登录用户管理自己工作区的接口；API token 不能访问，避免泄露的 token 给自己续命。 */
export async function handleWorkspaceRoute(
  config: ApiRuntimeConfig,
  services: ApiServices,
  request: IncomingMessage,
  response: ServerResponse,
  requestId: string | undefined,
  pathname: string
): Promise<boolean> {
  const method = request.method ?? "GET";

  if (method === "GET" && pathname === "/api/v1/checklists") {
    sendJson(response, 200, { data: await listChecklists(services, requireUser(request)) }, requestId);
    return true;
  }

  if (method === "POST" && pathname === "/api/v1/projects") {
    const userId = requireUser(request);
    const body = await readObject(request);
    const { project, token } = await createProject(services, userId, body);
    response.setHeader("Cache-Control", "no-store");
    sendJson(response, 201, serializeAgentAccess(config, project, token), requestId);
    return true;
  }

  const tokens = /^\/api\/v1\/projects\/([^/]+)\/api-tokens(?:\/([0-9a-f-]{36}))?$/u.exec(pathname);
  if (tokens?.[1] === undefined) {
    return false;
  }
  const userId = requireUser(request);
  const project = await services.projectService.getProjectBySlug(decodeURIComponent(tokens[1]));
  await services.projectPermissionService.assertCanManageToken(userId, project.id);
  const tokenId = tokens[2];

  if (method === "GET" && tokenId === undefined) {
    const rows = await services.prisma.apiToken.findMany({
      where: { projectId: project.id, revokedAt: null },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, tokenPrefix: true, createdAt: true, lastUsedAt: true }
    });
    sendJson(response, 200, { data: rows }, requestId);
    return true;
  }

  if (method === "POST" && tokenId === undefined) {
    const name = readText(await readObject(request), "name", 160);
    const token = await services.apiTokenService.createToken(project.id, {
      name,
      scopes: AGENT_TOKEN_SCOPES,
      createdByUserId: userId
    });
    response.setHeader("Cache-Control", "no-store");
    sendJson(response, 201, serializeAgentAccess(config, project, token.token), requestId);
    return true;
  }

  if (method === "DELETE" && tokenId !== undefined) {
    const owned = await services.prisma.apiToken.count({
      where: { id: tokenId, projectId: project.id }
    });
    if (owned === 0) {
      throw new HttpError({ status: 404, code: ApiErrorCode.NotFound, message: "API token was not found" });
    }
    await services.apiTokenService.revokeToken(tokenId);
    sendNoContent(response, requestId);
    return true;
  }

  return false;
}

async function listChecklists(services: ApiServices, userId: string) {
  const rows = await services.prisma.checklist.findMany({
    where: { status: "ACTIVE", project: { members: { some: { userId } } } },
    // 还没交回的排在最前面，它们才是需要人处理的。
    orderBy: [{ submittedAt: { sort: "desc", nulls: "first" } }, { updatedAt: "desc" }],
    take: MAX_LISTED_CHECKLISTS,
    select: {
      slug: true,
      title: true,
      submittedAt: true,
      updatedAt: true,
      project: { select: { slug: true, name: true } },
      requirement: { select: { key: true } },
      items: { select: { result: { select: { status: true } } } }
    }
  });

  return rows.map(({ items, project, requirement, ...row }) => {
    const counts = { pending: 0, passed: 0, failed: 0, skipped: 0 };
    for (const item of items) {
      counts[toStatus(item.result?.status)] += 1;
    }
    return { ...row, project, requirementKey: requirement.key, counts };
  });
}

function toStatus(status: string | undefined): ChecklistItemResultStatus {
  return (status?.toLowerCase() ?? ChecklistItemResultStatus.Pending) as ChecklistItemResultStatus;
}

async function createProject(services: ApiServices, userId: string, body: Record<string, unknown>) {
  const name = readText(body, "name", 160);
  const slug = normalizeProjectSlug(readText(body, "slug", 80));
  const ownsAny = await services.prisma.projectMember.count({ where: { userId, role: "OWNER" } });
  if (ownsAny === 0) {
    throw new HttpError({
      status: 403,
      code: ApiErrorCode.Forbidden,
      message: "Only project owners can create projects"
    });
  }
  const project = await services.prisma.project
    .create({ data: { slug, name, members: { create: { userId, role: "OWNER" } } } })
    .catch((error: unknown) => {
      if ((error as { code?: unknown }).code === "P2002") {
        throw new HttpError({
          status: 409,
          code: ApiErrorCode.Conflict,
          message: "Project slug is already in use"
        });
      }
      throw error;
    });
  const token = await services.apiTokenService.createToken(project.id, {
    name: "default",
    scopes: AGENT_TOKEN_SCOPES,
    createdByUserId: userId
  });
  return { project, token: token.token };
}

function requireUser(request: IncomingMessage): string {
  const userId = getHeader(request, "x-user-id")?.trim();
  if (!userId) {
    throw new HttpError({
      status: 401,
      code: ApiErrorCode.Unauthorized,
      message: "User authentication is required"
    });
  }
  return userId;
}

async function readObject(request: IncomingMessage): Promise<Record<string, unknown>> {
  const body = await readJsonBody(request, 16 * 1024);
  return body !== null && typeof body === "object" ? (body as Record<string, unknown>) : {};
}

function readText(body: Record<string, unknown>, name: string, maxLength: number): string {
  const value = typeof body[name] === "string" ? (body[name] as string).trim() : "";
  if (value.length === 0 || value.length > maxLength) {
    throw new HttpError({
      status: 400,
      code: ApiErrorCode.ValidationError,
      message: `${name} must be 1-${maxLength} characters`
    });
  }
  return value;
}
