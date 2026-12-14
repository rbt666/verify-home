import { randomUUID } from "node:crypto";
import { MAX_MANUAL_FILE_BYTES, manualContentType } from "./manual-upload.js";
import { join } from "node:path";
import { WebPreviewStore, unpack, MAX_PREVIEW_SIZE } from "./web-preview.js";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { pathToFileURL } from "node:url";

import {
  ApiErrorCode,
  ApiTokenScope,
  ReviewStatusValues,
  uploadMetadataSchema,
  type ReviewStatus
} from "@verify-home/shared";

import { readRuntimeConfig, type ApiRuntimeConfig } from "./config.js";
import { createApiServices, type ApiServices } from "./composition.js";
import {
  HttpError,
  applyCors,
  getBearerToken,
  getHeader,
  readJsonBody,
  requestIdFrom,
  sendError,
  sendJson,
  sendNoContent
} from "./http-utils.js";
import { handleAuthRoute, resolveRequestUser } from "./auth-routes.js";
import type { LocalObjectStorageAdapter } from "./local-object-storage.js";
import { parseMultipartRequest } from "./multipart.js";
import { handleWorkspaceRoute } from "./workspace-routes.js";
import {
  serializeChecklistDetail,
  serializeChecklistFeedback,
  serializeChecklistResult,
  serializeChecklistScreenshot,
  serializePreviewRunDetail,
  serializePreviewRunList,
  serializeReview
} from "./serializers.js";
import type { PreviewRunViewer } from "../modules/preview-run/application/services/index.js";
import type { Project } from "../modules/project/index.js";
import type { AuthenticatedApiToken } from "../modules/auth/application/services/index.js";

export function createApiHttpServer(config: ApiRuntimeConfig, services: ApiServices) {
  return createServer(async (request, response) => {
    applyCors(response, config);
    const requestId = requestIdFrom(request);

    if (request.method === "OPTIONS") {
      sendNoContent(response, requestId);
      return;
    }

    try {
      await resolveRequestUser(config, services, request);
      await routeRequest(config, services, request, response, requestId);
    } catch (error) {
      sendError(response, error, requestId);
    }
  });
}

async function routeRequest(
  config: ApiRuntimeConfig,
  services: ApiServices,
  request: IncomingMessage,
  response: ServerResponse,
  requestId: string | undefined
): Promise<void> {
  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);
  const pathname = url.pathname;
  const method = request.method ?? "GET";

  if (pathname.startsWith("/api/v1/auth/")) {
    await handleAuthRoute(config, services, request, response, requestId, pathname);
    return;
  }

  if (await handleWorkspaceRoute(config, services, request, response, requestId, pathname)) {
    return;
  }

  if (method === "POST" && pathname === "/api/v1/images") {
    requireUserId(request);
    const { files } = await parseMultipartRequest(request, {
      files: 1,
      fileSize: MAX_MANUAL_FILE_BYTES + 1
    });
    const file = files[0];
    if (!file) {
      throw new HttpError({ status: 400, code: ApiErrorCode.ValidationError, message: "File required" });
    }
    const body = file.body instanceof Uint8Array ? file.body : new Uint8Array(file.body);
    const contentType = manualContentType(file.filename, file.contentType, body);
    const id = randomUUID();
    await services.objectStorage.putObject({ key: `manual-images/${id}`, body, contentType });
    sendJson(response, 201, { url: `/api/v1/images/${id}`, contentType }, requestId);
    return;
  }

  const imageRoute = /^\/api\/v1\/images\/([a-f0-9-]{36})(\/download-link)?$/u.exec(pathname);
  if (method === "GET" && imageRoute) {
    requireUserId(request);
    const key = `manual-images/${imageRoute[1]}`;
    if (!await services.objectStorage.headObject({ key })) {
      throw new HttpError({ status: 404, code: ApiErrorCode.NotFound, message: "Image not found" });
    }
    const { url, expiresAt } = await services.objectStorage.getSignedReadUrl({ key });
    if (imageRoute[2]) {
      response.setHeader("Cache-Control", "private, no-store");
      sendJson(response, 200, { url, expiresAt }, requestId);
      return;
    }
    response.writeHead(302, { Location: url, "Cache-Control": "private, no-store" });
    response.end();
    return;
  }

  const webPreviews = new WebPreviewStore(join(config.storage.localDir, "web-previews"));
  if ((method === "GET" || method === "HEAD") && pathname.startsWith("/preview/")) {
    await webPreviews.serve(request, response, pathname, config.publicWebBaseUrl);
    return;
  }
  const webPreviewRoute = /^\/api\/v1\/web-previews(?:\/([0-9a-f-]{36})(\/versions)?)?$/u.exec(pathname);
  if (webPreviewRoute && (method === "POST" || method === "DELETE")) {
    const actor = await requireApiToken(services, request, [ApiTokenScope.WebPreviewWrite]);
    const id = webPreviewRoute[1];
    if (method === "DELETE" && id && !webPreviewRoute[2]) {
      await webPreviews.revoke(id, actor.projectId); sendNoContent(response, requestId); return;
    }
    if (method !== "POST" || (id && !webPreviewRoute[2])) throw new HttpError({status:400,code:ApiErrorCode.ValidationError,message:"Invalid publish route"});
    const upload = await parseMultipartRequest(request, {files:1,fileSize:MAX_PREVIEW_SIZE + 1,fieldSize:4096});
    if (upload.files.length !== 1) throw new HttpError({status:400,code:ApiErrorCode.ValidationError,message:"Exactly one file is required"});
    let metadata: Record<string, unknown>;
    try { metadata = asRecord(JSON.parse(upload.fields.get("metadata") ?? "{}")); } catch { throw new HttpError({status:400,code:ApiErrorCode.ValidationError,message:"Invalid metadata JSON"}); }
    const title = readRequiredString(metadata, "title");
    if (title.length > 200) throw new HttpError({status:400,code:ApiErrorCode.ValidationError,message:"Title exceeds 200 characters"});
    const file = upload.files[0]!;
    const published = await webPreviews.publish(actor.projectId, title, await unpack(file.filename, Buffer.from(file.body instanceof ArrayBuffer ? new Uint8Array(file.body) : file.body)), id);
    sendJson(response,201,{id:published.id,version:published.version,previewUrl:`${config.publicWebBaseUrl}/preview/${published.id}/`},requestId); return;
  }

  if (method === "GET" && pathname === "/health") {
    sendJson(response, 200, { status: "ok", app: "verify-home-api" }, requestId);
    return;
  }

  if (method === "POST" && pathname === "/api/v1/admin/bootstrap-project") {
    await handleBootstrapProject(config, services, request, response, requestId);
    return;
  }

  const tokenRoute = /^\/api\/v1\/admin\/projects\/([^/]+)\/api-tokens$/u.exec(pathname);
  if (method === "POST" && tokenRoute?.[1] !== undefined) {
    await handleCreateProjectToken(config, services, request, response, requestId, decodeURIComponent(tokenRoute[1]));
    return;
  }

  if (method === "POST" && pathname === "/api/v1/preview-runs") {
    await handleUploadPreviewRun(services, request, response, requestId);
    return;
  }

  if (method === "GET" && pathname === "/api/v1/projects") {
    await handleListProjects(config, services, request, response, requestId);
    return;
  }

  const projectRunsRoute = /^\/api\/v1\/projects\/([^/]+)\/preview-runs$/u.exec(pathname);
  if (method === "GET" && projectRunsRoute?.[1] !== undefined) {
    await handleListPreviewRuns(config, services, request, response, requestId, url, decodeURIComponent(projectRunsRoute[1]));
    return;
  }

  const reviewLatestRoute = /^\/api\/v1\/preview-runs\/([^/]+)\/review\/latest$/u.exec(pathname);
  if (method === "GET" && reviewLatestRoute?.[1] !== undefined) {
    await handleLatestReview(config, services, request, response, requestId, decodeURIComponent(reviewLatestRoute[1]));
    return;
  }

  const reviewRoute = /^\/api\/v1\/preview-runs\/([^/]+)\/review$/u.exec(pathname);
  if (method === "POST" && reviewRoute?.[1] !== undefined) {
    await handleSubmitReview(services, request, response, requestId, decodeURIComponent(reviewRoute[1]));
    return;
  }

  const shareRoute = /^\/api\/v1\/preview-runs\/([^/]+)\/share-links$/u.exec(pathname);
  if (method === "POST" && shareRoute?.[1] !== undefined) {
    await handleCreateShareLink(services, request, response, requestId, decodeURIComponent(shareRoute[1]));
    return;
  }

  if (method === "GET" && pathname === "/api/v1/share/preview-run") {
    await handleSharedPreview(services, request, response, requestId);
    return;
  }

  const runRoute = /^\/api\/v1\/preview-runs\/([^/]+)$/u.exec(pathname);
  if (method === "GET" && runRoute?.[1] !== undefined) {
    await handleGetPreviewRun(config, services, request, response, requestId, decodeURIComponent(runRoute[1]));
    return;
  }

  const checklistPushRoute = /^\/api\/v1\/projects\/([^/]+)\/checklists$/u.exec(pathname);
  if (method === "POST" && checklistPushRoute?.[1] !== undefined) {
    await handlePushChecklist(services, request, response, requestId, decodeURIComponent(checklistPushRoute[1]));
    return;
  }

  const checklistFeedbackRoute =
    /^\/api\/v1\/projects\/([^/]+)\/checklists\/([^/]+)\/feedback$/u.exec(pathname);
  if (method === "GET" && checklistFeedbackRoute?.[1] !== undefined && checklistFeedbackRoute[2] !== undefined) {
    await handleChecklistFeedback(
      services,
      request,
      response,
      requestId,
      decodeURIComponent(checklistFeedbackRoute[1]),
      decodeURIComponent(checklistFeedbackRoute[2])
    );
    return;
  }

  const checklistSubmitRoute =
    /^\/api\/v1\/projects\/([^/]+)\/checklists\/([^/]+)\/submit$/u.exec(pathname);
  if (method === "POST" && checklistSubmitRoute?.[1] !== undefined && checklistSubmitRoute[2] !== undefined) {
    await handleSubmitChecklist(
      services,
      request,
      response,
      requestId,
      decodeURIComponent(checklistSubmitRoute[1]),
      decodeURIComponent(checklistSubmitRoute[2])
    );
    return;
  }

  const checklistDetailRoute =
    /^\/api\/v1\/projects\/([^/]+)\/checklists\/([^/]+)$/u.exec(pathname);
  if (method === "GET" && checklistDetailRoute?.[1] !== undefined && checklistDetailRoute[2] !== undefined) {
    await handleGetChecklist(
      services,
      request,
      response,
      requestId,
      decodeURIComponent(checklistDetailRoute[1]),
      decodeURIComponent(checklistDetailRoute[2])
    );
    return;
  }

  const checklistResultRoute = /^\/api\/v1\/checklist-items\/([^/]+)\/result$/u.exec(pathname);
  if (method === "PATCH" && checklistResultRoute?.[1] !== undefined) {
    await handleUpdateChecklistResult(services, request, response, requestId, decodeURIComponent(checklistResultRoute[1]));
    return;
  }

  const checklistScreenshotRoute = /^\/api\/v1\/checklist-items\/([^/]+)\/screenshots$/u.exec(pathname);
  if (method === "POST" && checklistScreenshotRoute?.[1] !== undefined) {
    await handleUploadChecklistScreenshot(
      services,
      request,
      response,
      requestId,
      decodeURIComponent(checklistScreenshotRoute[1])
    );
    return;
  }

  const checklistScreenshotDeleteRoute = /^\/api\/v1\/checklist-screenshots\/([^/]+)$/u.exec(pathname);
  if (method === "DELETE" && checklistScreenshotDeleteRoute?.[1] !== undefined) {
    await handleDeleteChecklistScreenshot(
      services,
      request,
      response,
      requestId,
      decodeURIComponent(checklistScreenshotDeleteRoute[1])
    );
    return;
  }

  const storageRoute = /^\/api\/v1\/storage\/(.+)$/u.exec(pathname);
  if (method === "GET" && storageRoute?.[1] !== undefined) {
    await handleLocalStorageRead(services, response, decodeStorageKey(storageRoute[1]), url);
    return;
  }

  throw new HttpError({
    status: 404,
    code: ApiErrorCode.InternalError,
    message: "Route was not found"
  });
}

async function handleBootstrapProject(
  config: ApiRuntimeConfig,
  services: ApiServices,
  request: IncomingMessage,
  response: ServerResponse,
  requestId: string | undefined
): Promise<void> {
  requireBootstrapToken(config, request);
  const body = await readJsonBody(request);
  const input = asRecord(body);
  const slug = readRequiredString(input, "slug");
  const name = readRequiredString(input, "name");
  const ownerEmail = readOptionalString(input, "ownerEmail") ?? "demo@verify-home.local";
  const ownerDisplayName = readOptionalString(input, "ownerDisplayName") ?? "Verify Home Owner";
  const tokenName = readOptionalString(input, "tokenName") ?? "Default upload token";
  const description = readOptionalString(input, "description");

  const user = await services.prisma.user.upsert({
    where: { email: ownerEmail },
    update: { displayName: ownerDisplayName },
    create: { email: ownerEmail, displayName: ownerDisplayName }
  });
  const project = await services.prisma.project.upsert({
    where: { slug },
    update: { name, ...(description !== undefined ? { description } : {}) },
    create: { slug, name, ...(description !== undefined ? { description } : {}) }
  });
  await services.prisma.projectMember.upsert({
    where: {
      projectId_userId: {
        projectId: project.id,
        userId: user.id
      }
    },
    update: { role: "OWNER" },
    create: { projectId: project.id, userId: user.id, role: "OWNER" }
  });
  const token = await services.apiTokenService.createToken(project.id, {
    name: tokenName,
    scopes: [
      ApiTokenScope.PreviewWrite,
      ApiTokenScope.PreviewRead,
      ApiTokenScope.ProjectRead,
      ApiTokenScope.ChecklistWrite,
      ApiTokenScope.ChecklistRead
    ],
    createdByUserId: user.id
  });

  sendJson(
    response,
    201,
    {
      user: { id: user.id, email: user.email, displayName: user.displayName },
      project: { id: project.id, slug: project.slug, name: project.name },
      apiToken: {
        id: token.id,
        name: token.name,
        token: token.token,
        tokenPrefix: token.tokenPrefix,
        scopes: token.scopes,
        expiresAt: token.expiresAt?.toISOString() ?? null
      }
    },
    requestId
  );
}

async function handleCreateProjectToken(
  config: ApiRuntimeConfig,
  services: ApiServices,
  request: IncomingMessage,
  response: ServerResponse,
  requestId: string | undefined,
  projectSlug: string
): Promise<void> {
  requireBootstrapToken(config, request);
  const project = await services.projectService.getProjectBySlug(projectSlug);
  const body = asRecord(await readJsonBody(request));
  const token = await services.apiTokenService.createToken(project.id, {
    name: readOptionalString(body, "name") ?? "Upload token",
    scopes: body.purpose === "web-preview" ? [ApiTokenScope.WebPreviewWrite] : [
      ApiTokenScope.PreviewWrite,
      ApiTokenScope.PreviewRead,
      ApiTokenScope.ProjectRead,
      ApiTokenScope.ChecklistWrite,
      ApiTokenScope.ChecklistRead
    ]
  });

  sendJson(response, 201, {
    id: token.id,
    token: token.token,
    tokenPrefix: token.tokenPrefix,
    scopes: token.scopes
  }, requestId);
}

async function handleUploadPreviewRun(
  services: ApiServices,
  request: IncomingMessage,
  response: ServerResponse,
  requestId: string | undefined
): Promise<void> {
  const actor = await requireApiToken(services, request, [ApiTokenScope.PreviewWrite]);
  const project = await services.prisma.project.findUnique({ where: { id: actor.projectId } });
  if (project === null) {
    throw new HttpError({
      status: 404,
      code: ApiErrorCode.ProjectNotFound,
      message: "API token project was not found"
    });
  }

  const multipart = await parseMultipartRequest(request);
  const metadataRaw = multipart.fields.get("metadata");
  if (metadataRaw === undefined) {
    throw new HttpError({
      status: 400,
      code: ApiErrorCode.ValidationError,
      message: "metadata field is required"
    });
  }
  const metadata = parseUploadMetadata(metadataRaw);
  if (metadata.projectKey !== project.slug) {
    throw new HttpError({
      status: 400,
      code: ApiErrorCode.ValidationError,
      message: "metadata.projectKey must match the API token project"
    });
  }

  const idempotencyKey = getHeader(request, "idempotency-key");
  const uploadInput: Parameters<ApiServices["uploadService"]["createRunFromMultipart"]>[0] = {
    actor: {
      projectId: actor.projectId,
      tokenId: actor.id
    },
    metadata,
    files: multipart.files,
    ...(idempotencyKey !== undefined ? { idempotencyKey } : {})
  };
  const result = await services.uploadService.createRunFromMultipart(uploadInput);

  sendJson(response, 201, result, requestId);
}

async function handleListPreviewRuns(
  config: ApiRuntimeConfig,
  services: ApiServices,
  request: IncomingMessage,
  response: ServerResponse,
  requestId: string | undefined,
  url: URL,
  projectSlug: string
): Promise<void> {
  const project = await services.projectService.getProjectBySlug(projectSlug);
  const viewer = await resolveViewer(config, services, request, project.id);
  const requirementKey = url.searchParams.get("requirementKey") ?? undefined;
  const requirement =
    requirementKey === undefined
      ? null
      : await new PrismaRequirementLookup(services.prisma).getRequirement(project.id, requirementKey);
  const reviewStatus = readReviewStatus(url.searchParams.get("reviewStatus") ?? undefined);
  const result = await services.queryService.listRuns({
    projectId: project.id,
    ...(requirement !== null ? { requirementId: requirement.id } : {}),
    ...(reviewStatus !== undefined ? { reviewStatus } : {}),
    pagination: {
      page: readPositiveInt(url.searchParams.get("page") ?? undefined, 1),
      pageSize: readPositiveInt(url.searchParams.get("pageSize") ?? undefined, 20)
    },
    viewer
  });
  const coverScreenshots = new Map<string, Record<string, unknown>>();
  await Promise.all(
    result.data.map(async (run) => {
      if (run.coverAssetId === undefined) return;
      const signed = await services.assetService.getSignedUrl(run.coverAssetId, viewer);
      coverScreenshots.set(run.id, {
        id: signed.assetId,
        url: signed.url,
        ...(signed.width !== undefined ? { width: signed.width } : {}),
        ...(signed.height !== undefined ? { height: signed.height } : {}),
        contentType: signed.contentType,
        expiresAt: signed.expiresAt.toISOString()
      });
    })
  );

  sendJson(
    response,
    200,
    await serializePreviewRunList(
      services.prisma,
      project.id,
      result.data,
      result.pageInfo,
      coverScreenshots
    ),
    requestId
  );
}

async function handleListProjects(
  config: ApiRuntimeConfig,
  services: ApiServices,
  request: IncomingMessage,
  response: ServerResponse,
  requestId: string | undefined
): Promise<void> {
  const projectIds = await resolveVisibleProjectIds(config, services, request);
  const projects = await services.prisma.project.findMany({
    ...(projectIds !== undefined ? { where: { id: { in: [...projectIds] } } } : {}),
    orderBy: { updatedAt: "desc" },
    include: {
      _count: { select: { previewRuns: true, screenshotAssets: true } },
      previewRuns: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { createdAt: true }
      }
    }
  });

  sendJson(
    response,
    200,
    {
      data: projects.map((project) => ({
        id: project.id,
        slug: project.slug,
        name: project.name,
        ...(project.description !== null ? { description: project.description } : {}),
        runCount: project._count.previewRuns,
        screenshotCount: project._count.screenshotAssets,
        ...(project.previewRuns[0] !== undefined
          ? { latestRunAt: project.previewRuns[0].createdAt.toISOString() }
          : {})
      }))
    },
    requestId
  );
}

async function handleGetPreviewRun(
  config: ApiRuntimeConfig,
  services: ApiServices,
  request: IncomingMessage,
  response: ServerResponse,
  requestId: string | undefined,
  runId: string
): Promise<void> {
  const viewer = await resolveViewer(config, services, request);
  const detail = await services.queryService.getRunDetail({ runId, viewer });
  sendJson(response, 200, await serializePreviewRunDetail(services.prisma, detail), requestId);
}

async function handleLatestReview(
  config: ApiRuntimeConfig,
  services: ApiServices,
  request: IncomingMessage,
  response: ServerResponse,
  requestId: string | undefined,
  runId: string
): Promise<void> {
  const viewer = await resolveViewer(config, services, request);
  await services.queryService.getRunDetail({ runId, viewer });
  sendJson(response, 200, serializeReview(await services.reviewService.getLatestReview(runId)), requestId);
}

async function handleSubmitReview(
  services: ApiServices,
  request: IncomingMessage,
  response: ServerResponse,
  requestId: string | undefined,
  runId: string
): Promise<void> {
  const userId = requireUserId(request);
  const body = asRecord(await readJsonBody(request));
  const status = readReviewStatus(readRequiredString(body, "status"));
  if (status === undefined) {
    throw new HttpError({
      status: 400,
      code: ApiErrorCode.ValidationError,
      message: "Review status is invalid"
    });
  }
  const comment = readOptionalString(body, "comment");
  const input: Parameters<ApiServices["reviewService"]["setReviewStatus"]>[2] = {
    status,
    ...(comment !== undefined ? { comment } : {})
  };
  const review = await services.reviewService.setReviewStatus(
    runId,
    { userId },
    input
  );
  sendJson(response, 201, serializeReview(review), requestId);
}

async function handleCreateShareLink(
  services: ApiServices,
  request: IncomingMessage,
  response: ServerResponse,
  requestId: string | undefined,
  runId: string
): Promise<void> {
  const userId = requireUserId(request);
  const body = asRecord(await readJsonBody(request));
  const created = await services.shareLinkService.createShareLink(runId, { userId }, {
    expiresInHours: readPositiveInt(readOptionalString(body, "expiresInHours"), 72)
  });
  sendJson(response, 201, {
    url: created.url,
    token: created.token,
    expiresAt: created.shareLink.expiresAt?.toISOString()
  }, requestId);
}

async function handleSharedPreview(
  services: ApiServices,
  request: IncomingMessage,
  response: ServerResponse,
  requestId: string | undefined
): Promise<void> {
  const shareToken = getHeader(request, "x-share-token");
  if (shareToken === undefined) {
    throw new HttpError({
      status: 401,
      code: ApiErrorCode.Unauthorized,
      message: "X-Share-Token is required"
    });
  }
  const resolved = await services.shareLinkService.resolveShareToken(shareToken);
  const detail = await services.queryService.getRunDetail({
    runId: resolved.authorization.runId,
    viewer: {
      shareLinkId: resolved.authorization.shareLinkId,
      projectId: resolved.authorization.projectId
    }
  });
  sendJson(response, 200, await serializePreviewRunDetail(services.prisma, detail), requestId);
}

async function handlePushChecklist(
  services: ApiServices,
  request: IncomingMessage,
  response: ServerResponse,
  requestId: string | undefined,
  projectSlug: string
): Promise<void> {
  const { actor, project } = await requireProjectApiToken(
    services,
    request,
    [ApiTokenScope.ChecklistWrite],
    projectSlug
  );

  const idempotencyKey = getHeader(request, "idempotency-key");
  const result = await services.checklistImportService.importChecklist({
    actor: {
      projectId: project.id,
      projectSlug: project.slug,
      tokenId: actor.id
    },
    payload: await readJsonBody(request),
    ...(idempotencyKey !== undefined ? { idempotencyKey } : {})
  });

  sendJson(response, result.created ? 201 : 200, result, requestId);
}

async function handleGetChecklist(
  services: ApiServices,
  request: IncomingMessage,
  response: ServerResponse,
  requestId: string | undefined,
  projectSlug: string,
  slug: string
): Promise<void> {
  const userId = requireUserId(request);
  const project = await services.projectService.getProjectBySlug(projectSlug);
  const view = await services.checklistService.getDetail(project.id, slug, { userId });
  sendJson(response, 200, serializeChecklistDetail(view), requestId);
}

async function handleUpdateChecklistResult(
  services: ApiServices,
  request: IncomingMessage,
  response: ServerResponse,
  requestId: string | undefined,
  itemId: string
): Promise<void> {
  const userId = requireUserId(request);
  requireUuidParam(itemId, "itemId");
  const body = asRecord(await readJsonBody(request));
  const version = body.version;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 0) {
    throw new HttpError({
      status: 400,
      code: ApiErrorCode.ValidationError,
      message: "version is required and must be a non-negative integer"
    });
  }

  const status = readOptionalString(body, "status");
  const note = readNullableString(body, "note");
  const result = await services.checklistService.updateResult({
    itemId,
    viewer: { userId },
    version,
    ...(status !== undefined ? { status } : {}),
    ...(note !== undefined ? { note } : {})
  });

  sendJson(response, 200, serializeChecklistResult(result), requestId);
}

async function handleUploadChecklistScreenshot(
  services: ApiServices,
  request: IncomingMessage,
  response: ServerResponse,
  requestId: string | undefined,
  itemId: string
): Promise<void> {
  const userId = requireUserId(request);
  requireUuidParam(itemId, "itemId");
  const multipart = await parseMultipartRequest(request, { files: 1 });
  const file = multipart.files[0];
  if (file === undefined) {
    throw new HttpError({
      status: 400,
      code: ApiErrorCode.ValidationError,
      message: "A screenshot file is required"
    });
  }

  const screenshot = await services.checklistService.uploadScreenshot({
    itemId,
    viewer: { userId },
    originalFilename: file.filename,
    contentType: file.contentType,
    body: file.body
  });

  sendJson(response, 201, serializeChecklistScreenshot(screenshot), requestId);
}

async function handleDeleteChecklistScreenshot(
  services: ApiServices,
  request: IncomingMessage,
  response: ServerResponse,
  requestId: string | undefined,
  assetId: string
): Promise<void> {
  const userId = requireUserId(request);
  requireUuidParam(assetId, "assetId");
  await services.checklistService.deleteScreenshot(assetId, { userId });
  sendNoContent(response, requestId);
}

async function handleSubmitChecklist(
  services: ApiServices,
  request: IncomingMessage,
  response: ServerResponse,
  requestId: string | undefined,
  projectSlug: string,
  slug: string
): Promise<void> {
  const userId = requireUserId(request);
  const project = await services.projectService.getProjectBySlug(projectSlug);
  const { roundId } = asRecord(await readJsonBody(request));
  if (typeof roundId !== "string") {
    throw new HttpError({ status: 409, code: ApiErrorCode.Conflict, message: "Refresh the checklist before handing back." });
  }
  requireUuidParam(roundId, "roundId");
  const submittedAt = await services.checklistService.submit(project.id, slug, { userId }, roundId);
  sendJson(response, 200, { submittedAt: submittedAt.toISOString() }, requestId);
}

async function handleChecklistFeedback(
  services: ApiServices,
  request: IncomingMessage,
  response: ServerResponse,
  requestId: string | undefined,
  projectSlug: string,
  slug: string
): Promise<void> {
  const { actor, project } = await requireProjectApiToken(
    services,
    request,
    [ApiTokenScope.ChecklistRead],
    projectSlug
  );

  const feedback = await services.checklistService.getFeedback(project.id, slug, {
    tokenId: actor.id
  });
  sendJson(response, 200, serializeChecklistFeedback(feedback), requestId);
}

async function handleLocalStorageRead(
  services: ApiServices,
  response: ServerResponse,
  storageKey: string,
  url: URL
): Promise<void> {
  if (services.localStorage === undefined) {
    throw new HttpError({
      status: 404,
      code: ApiErrorCode.InternalError,
      message: "Local storage is not enabled"
    });
  }
  assertSignedStorageUrlIsValid(services.localStorage, storageKey, url);
  const object = await services.localStorage.readObject(storageKey);
  if (object === null) {
    throw new HttpError({
      status: 404,
      code: ApiErrorCode.InternalError,
      message: "Stored object was not found"
    });
  }
  response.statusCode = 200;
  response.setHeader("Content-Type", object.contentType);
  response.setHeader("Content-Length", String(object.contentLength));
  response.setHeader("Last-Modified", object.lastModified.toUTCString());
  response.end(Buffer.from(object.body));
}

function requireBootstrapToken(config: ApiRuntimeConfig, request: IncomingMessage): void {
  if (config.bootstrapToken === undefined) {
    throw new HttpError({
      status: 503,
      code: ApiErrorCode.Unauthorized,
      message: "Bootstrap API is disabled. Set VERIFY_HOME_BOOTSTRAP_TOKEN to enable it."
    });
  }
  const token = getHeader(request, "x-bootstrap-token") ?? getBearerToken(request);
  if (token !== config.bootstrapToken) {
    throw new HttpError({
      status: 401,
      code: ApiErrorCode.Unauthorized,
      message: "Bootstrap token is invalid"
    });
  }
}

async function requireApiToken(
  services: ApiServices,
  request: IncomingMessage,
  scopes: readonly string[]
): Promise<AuthenticatedApiToken> {
  const token = getBearerToken(request);
  if (token === undefined) {
    throw new HttpError({
      status: 401,
      code: ApiErrorCode.Unauthorized,
      message: "Bearer API token is required"
    });
  }
  return services.authService.verifyApiToken(token, { requiredScopes: scopes as never });
}

async function requireProjectApiToken(
  services: ApiServices,
  request: IncomingMessage,
  scopes: readonly string[],
  projectSlug: string
): Promise<{ actor: AuthenticatedApiToken; project: Project }> {
  const actor = await requireApiToken(services, request, scopes);
  const project = await services.projectService.getProjectBySlug(projectSlug);
  if (project.id !== actor.projectId) {
    throw new HttpError({
      status: 403,
      code: ApiErrorCode.Forbidden,
      message: "API token does not belong to this project"
    });
  }
  return { actor, project };
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

function requireUuidParam(value: string, label: string): void {
  if (!UUID_PATTERN.test(value)) {
    throw new HttpError({
      status: 400,
      code: ApiErrorCode.ValidationError,
      message: `${label} must be a UUID`
    });
  }
}

async function resolveViewer(
  config: ApiRuntimeConfig,
  services: ApiServices,
  request: IncomingMessage,
  projectId?: string
): Promise<PreviewRunViewer> {
  const shareToken = getHeader(request, "x-share-token");
  if (shareToken !== undefined) {
    const resolved = await services.shareLinkService.resolveShareToken(shareToken);
    return {
      shareLinkId: resolved.authorization.shareLinkId,
      projectId: resolved.authorization.projectId
    };
  }

  const bearer = getBearerToken(request);
  if (bearer !== undefined) {
    const actor = await services.authService.verifyApiToken(bearer, {
      requiredScopes: [ApiTokenScope.PreviewRead]
    });
    return {
      tokenId: actor.id,
      projectId: actor.projectId
    };
  }

  const userId = getHeader(request, "x-user-id");
  if (userId !== undefined && userId.trim().length > 0) {
    return { userId: userId.trim() };
  }

  if (config.allowAnonymousRead) {
    return {
      shareLinkId: "anonymous-read",
      ...(projectId !== undefined ? { projectId } : {})
    };
  }

  throw new HttpError({
    status: 401,
    code: ApiErrorCode.Unauthorized,
    message: "Viewer authentication is required"
  });
}

async function resolveVisibleProjectIds(
  config: ApiRuntimeConfig,
  services: ApiServices,
  request: IncomingMessage
): Promise<readonly string[] | undefined> {
  const shareToken = getHeader(request, "x-share-token");
  if (shareToken !== undefined) {
    const resolved = await services.shareLinkService.resolveShareToken(shareToken);
    return [resolved.authorization.projectId];
  }

  const bearer = getBearerToken(request);
  if (bearer !== undefined) {
    const actor = await services.authService.verifyApiToken(bearer, {
      requiredScopes: [ApiTokenScope.ProjectRead]
    });
    return [actor.projectId];
  }

  const userId = getHeader(request, "x-user-id");
  if (userId !== undefined && userId.trim().length > 0) {
    const memberships = await services.prisma.projectMember.findMany({
      where: { userId: userId.trim() },
      select: { projectId: true }
    });
    return memberships.map((membership) => membership.projectId);
  }

  if (config.allowAnonymousRead) {
    return undefined;
  }

  throw new HttpError({
    status: 401,
    code: ApiErrorCode.Unauthorized,
    message: "Viewer authentication is required"
  });
}

function requireUserId(request: IncomingMessage): string {
  const userId = getHeader(request, "x-user-id");
  if (userId === undefined || userId.trim().length === 0) {
    throw new HttpError({
      status: 401,
      code: ApiErrorCode.Unauthorized,
      message: "User authentication is required"
    });
  }
  return userId.trim();
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError({
      status: 400,
      code: ApiErrorCode.ValidationError,
      message: "Request body must be a JSON object"
    });
  }
  return value as Record<string, unknown>;
}

function readRequiredString(source: Record<string, unknown>, key: string): string {
  const value = readOptionalString(source, key);
  if (value === undefined) {
    throw new HttpError({
      status: 400,
      code: ApiErrorCode.ValidationError,
      message: `${key} is required`
    });
  }
  return value;
}

function readOptionalString(source: Record<string, unknown>, key: string): string | undefined {
  const value = source[key];
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  if (typeof value !== "string") {
    return undefined;
  }
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : undefined;
}

/** 记录框清空时前端传 null，与「本次不改这个字段」的 undefined 必须区分开。 */
function readNullableString(
  source: Record<string, unknown>,
  key: string
): string | null | undefined {
  if (!(key in source)) {
    return undefined;
  }

  const value = source[key];
  if (value === null) {
    return null;
  }

  if (typeof value !== "string") {
    throw new HttpError({
      status: 400,
      code: ApiErrorCode.ValidationError,
      message: `${key} must be a string or null`
    });
  }

  return value;
}

function readPositiveInt(value: string | undefined, fallback: number): number {
  if (value === undefined) {
    return fallback;
  }
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function readReviewStatus(value: string | undefined): ReviewStatus | undefined {
  return value !== undefined && ReviewStatusValues.includes(value as ReviewStatus)
    ? (value as ReviewStatus)
    : undefined;
}

function parseUploadMetadata(raw: string): ReturnType<typeof uploadMetadataSchema.parse> {
  try {
    return uploadMetadataSchema.parse(JSON.parse(raw));
  } catch {
    throw new HttpError({
      status: 400,
      code: ApiErrorCode.ValidationError,
      message: "metadata field must be valid upload metadata JSON"
    });
  }
}

function decodeStorageKey(value: string): string {
  return value.split("/").map(decodeURIComponent).join("/");
}

function assertSignedStorageUrlIsValid(
  storage: LocalObjectStorageAdapter,
  storageKey: string,
  url: URL
): void {
  const result = storage.verifySignedRead(
    storageKey,
    url.searchParams.get("expires"),
    url.searchParams.get("signature")
  );
  if (result !== "valid") {
    throw new HttpError({
      status: 403,
      code: ApiErrorCode.Forbidden,
      message: result === "expired" ? "Storage URL has expired" : "Storage URL signature is invalid"
    });
  }
}

class PrismaRequirementLookup {
  constructor(private readonly prisma: ApiServices["prisma"]) {}

  async getRequirement(projectId: string, key: string) {
    return this.prisma.requirement.findUnique({
      where: {
        projectId_key: {
          projectId,
          key
        }
      }
    });
  }
}

async function main(): Promise<void> {
  const config = readRuntimeConfig();
  const services = createApiServices(config);
  const server = createApiHttpServer(config, services);

  server.listen(config.port, config.host, () => {
    console.log(`verify-home-api listening on http://${config.host}:${config.port}`);
  });

  if (!config.trustUserHeader && (await services.setupService.isRequired())) {
    console.log(
      `\nFirst run: open this link to create the administrator account.\n\n  ${config.publicWebBaseUrl}/setup?code=${services.setupService.code}\n`
    );
  }

  const shutdown = async () => {
    server.close();
    await services.prisma.$disconnect();
  };
  process.once("SIGINT", () => void shutdown());
  process.once("SIGTERM", () => void shutdown());
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  void main();
}
