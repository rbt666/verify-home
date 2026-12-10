import { randomBytes } from "node:crypto";

import { createPrismaClient, type PrismaClient } from "@verify-home/database";
import { S3ObjectStorageAdapter, type ObjectStoragePort } from "@verify-home/storage";

import { AssetService } from "../modules/asset/application/index.js";
import { CryptoHashService } from "../modules/asset/adapters/index.js";
import { PrismaAssetRepository } from "../modules/asset/adapters/index.js";
import { AuditService } from "../modules/audit/index.js";
import {
  ChecklistImportService,
  ChecklistService,
  PrismaChecklistIdempotencyRepository,
  PrismaChecklistRepository
} from "../modules/checklist/index.js";
import { PrismaAuditRepository } from "../modules/audit/adapters/prisma/prisma-audit.repository.js";
import {
  ApiTokenService,
  AuthService,
  PrismaApiTokenRepository,
  PrismaCredentialRepository,
  PrismaSessionRepository,
  PrismaUserRepository,
  ScryptPasswordHasher,
  SessionService,
  Sha256TokenHasher,
  SystemClock
} from "../modules/auth/index.js";
import { PrismaPreviewStepRepository } from "../modules/preview-step/index.js";
import {
  PreviewRunQueryService,
  PreviewRunUploadService,
  createPrismaTransactionAwareClient,
  PrismaIdempotencyRepository,
  PrismaPreviewRunRepository,
  PrismaTransactionPort
} from "../modules/preview-run/index.js";
import { PrismaProjectMemberRepository, PrismaProjectRepository, ProjectPermissionService, ProjectService } from "../modules/project/index.js";
import { RequirementService } from "../modules/requirement/index.js";
import { PrismaRequirementRepository } from "../modules/requirement/adapters/prisma/prisma-requirement.repository.js";
import {
  PrismaPreviewRunReviewPort,
  PrismaReviewRepository,
  ReviewService
} from "../modules/review/index.js";
import {
  PrismaPreviewRunSharePort,
  PrismaShareLinkRepository,
  ShareLinkService
} from "../modules/share-link/index.js";
import type { AuditWritePort as ReviewAuditWritePort } from "../modules/review/ports/repositories.js";
import type { TokenHasher as ShareTokenHasher } from "../modules/share-link/ports/repositories.js";
import type { AuditAction } from "../modules/audit/domain/entities.js";

import { BasicImageInspector } from "./basic-image-inspector.js";
import type { ApiRuntimeConfig } from "./config.js";
import { LocalObjectStorageAdapter } from "./local-object-storage.js";
import { SetupService } from "./setup.js";
import { SharpThumbnailGenerator } from "./sharp-thumbnail-generator.js";

export interface ApiServices {
  readonly prisma: PrismaClient;
  readonly clock: SystemClock;
  readonly objectStorage: ObjectStoragePort;
  readonly localStorage?: LocalObjectStorageAdapter;
  readonly projectService: ProjectService;
  readonly projectPermissionService: ProjectPermissionService;
  readonly apiTokenService: ApiTokenService;
  readonly authService: AuthService;
  readonly sessionService: SessionService;
  readonly setupService: SetupService;
  readonly assetService: AssetService;
  readonly uploadService: PreviewRunUploadService;
  readonly queryService: PreviewRunQueryService;
  readonly reviewService: ReviewService;
  readonly shareLinkService: ShareLinkService;
  readonly checklistImportService: ChecklistImportService;
  readonly checklistService: ChecklistService;
}

export function createApiServices(config: ApiRuntimeConfig): ApiServices {
  const prisma = createPrismaClient();
  const prismaForAdapters = createPrismaTransactionAwareClient(prisma) as never;
  const clock = new SystemClock();
  const tokenHasher = new Sha256TokenHasher();
  const storage = createObjectStorage(config, clock);
  const assetRepository = new PrismaAssetRepository(prismaForAdapters);
  const assetService = new AssetService({
    repository: assetRepository,
    storage: storage.port,
    imageInspector: new BasicImageInspector(),
    hashService: new CryptoHashService(),
    clock,
    storageBucket: config.storage.bucket,
    signedUrlExpiresInSeconds: config.storage.signedUrlExpiresInSeconds,
    thumbnailGenerator: new SharpThumbnailGenerator()
  });
  const projectMemberRepository = new PrismaProjectMemberRepository(prismaForAdapters);
  const projectPermissionService = new ProjectPermissionService(projectMemberRepository);
  const requirementService = new RequirementService(new PrismaRequirementRepository(prismaForAdapters));
  const previewRunRepository = new PrismaPreviewRunRepository(prismaForAdapters);
  const auditService = new AuditService({
    auditLogs: new PrismaAuditRepository(prismaForAdapters),
    clock
  });
  const passwordHasher = new ScryptPasswordHasher();
  const apiTokenService = new ApiTokenService({
    apiTokenRepository: new PrismaApiTokenRepository(prismaForAdapters),
    tokenHasher,
    clock
  });
  const checklistRepository = new PrismaChecklistRepository(prismaForAdapters);

  return {
    prisma,
    clock,
    objectStorage: storage.port,
    ...(storage.localStorage !== undefined ? { localStorage: storage.localStorage } : {}),
    projectService: new ProjectService(new PrismaProjectRepository(prismaForAdapters)),
    projectPermissionService,
    apiTokenService,
    sessionService: new SessionService({
      credentials: new PrismaCredentialRepository(prisma),
      sessions: new PrismaSessionRepository(prisma),
      passwordHasher,
      tokenHasher,
      clock
    }),
    setupService: new SetupService({ prisma, apiTokenService, passwordHasher }),
    authService: new AuthService({
      userRepository: new PrismaUserRepository(prismaForAdapters),
      apiTokenRepository: new PrismaApiTokenRepository(prismaForAdapters),
      tokenHasher,
      clock
    }),
    assetService,
    uploadService: new PreviewRunUploadService({
      previewRuns: previewRunRepository,
      idempotency: new PrismaIdempotencyRepository(prismaForAdapters),
      requirements: requirementService,
      assets: assetService,
      steps: new PrismaPreviewStepRepository(prismaForAdapters),
      transaction: new PrismaTransactionPort(prismaForAdapters),
      clock,
      previewBaseUrl: config.publicWebBaseUrl
    }),
    queryService: new PreviewRunQueryService({
      previewRuns: previewRunRepository,
      steps: new PrismaPreviewStepRepository(prismaForAdapters),
      assets: assetService,
      permissions: projectPermissionService
    }),
    reviewService: new ReviewService({
      reviews: new PrismaReviewRepository(prismaForAdapters),
      previewRuns: new PrismaPreviewRunReviewPort(prismaForAdapters),
      permissions: projectPermissionService,
      audit: new ReviewAuditAdapter(auditService),
      clock
    }),
    shareLinkService: new ShareLinkService({
      shareLinks: new PrismaShareLinkRepository(prismaForAdapters),
      previewRuns: new PrismaPreviewRunSharePort(prismaForAdapters),
      permissions: projectPermissionService,
      tokenHasher: new AsyncTokenHasher(tokenHasher),
      randomTokenGenerator: new CryptoRandomTokenGenerator(),
      clock,
      shareBaseUrl: config.publicWebBaseUrl
    }),
    checklistImportService: new ChecklistImportService({
      checklists: checklistRepository,
      idempotency: new PrismaChecklistIdempotencyRepository(prismaForAdapters),
      requirements: requirementService,
      assets: assetService,
      clock,
      webBaseUrl: config.publicWebBaseUrl,
      apiBaseUrl: config.publicApiBaseUrl
    }),
    checklistService: new ChecklistService({
      checklists: checklistRepository,
      assets: assetService,
      permissions: projectPermissionService,
      clock,
      transaction: new PrismaTransactionPort(prismaForAdapters)
    })
  };
}

function createObjectStorage(
  config: ApiRuntimeConfig,
  clock: SystemClock
): { readonly port: ObjectStoragePort; readonly localStorage?: LocalObjectStorageAdapter } {
  if (config.storage.driver === "s3") {
    return {
      port: new S3ObjectStorageAdapter({
        bucket: config.storage.bucket,
        defaultSignedReadUrlExpiresInSeconds: config.storage.signedUrlExpiresInSeconds,
        ...(config.storage.s3?.region !== undefined ? { region: config.storage.s3.region } : {}),
        ...(config.storage.s3?.endpoint !== undefined ? { endpoint: config.storage.s3.endpoint } : {}),
        ...(config.storage.s3?.forcePathStyle !== undefined
          ? { forcePathStyle: config.storage.s3.forcePathStyle }
          : {}),
        ...(config.storage.s3?.accessKeyId !== undefined &&
        config.storage.s3.secretAccessKey !== undefined
          ? {
              credentials: {
                accessKeyId: config.storage.s3.accessKeyId,
                secretAccessKey: config.storage.s3.secretAccessKey
              }
            }
          : {})
      })
    };
  }

  const localStorage = new LocalObjectStorageAdapter({
    rootDir: config.storage.localDir,
    publicApiBaseUrl: config.publicApiBaseUrl,
    now: () => clock.now()
  });

  return {
    port: localStorage,
    localStorage
  };
}

class CryptoRandomTokenGenerator {
  async generateSecret(byteLength: number): Promise<string> {
    return randomBytes(byteLength).toString("base64url");
  }
}

class AsyncTokenHasher implements ShareTokenHasher {
  constructor(private readonly delegate: Sha256TokenHasher) {}

  async hash(value: string): Promise<string> {
    return this.delegate.hash(value);
  }
}

class ReviewAuditAdapter implements ReviewAuditWritePort {
  constructor(private readonly audit: AuditService) {}

  async write(event: Parameters<ReviewAuditWritePort["write"]>[0]): Promise<void> {
    await this.audit.write({
      projectId: event.projectId,
      actorType: "user",
      actorUserId: event.actorUserId,
      action: event.action as AuditAction,
      resourceType: event.resourceType,
      resourceId: event.resourceId,
      ...(event.metadata !== undefined ? { metadata: event.metadata } : {})
    });
  }
}
