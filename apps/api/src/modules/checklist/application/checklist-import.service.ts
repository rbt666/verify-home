import { createHash, randomUUID } from "node:crypto";

import { checklistPushSchema, type JsonObject } from "@verify-home/shared";

import { computeItemContentHash } from "../domain/content-hash.js";
import {
  ChecklistIdempotencyConflictError,
  ChecklistIdempotencyInProgressError,
  ChecklistValidationError
} from "../domain/errors.js";
import type { RequirementWritePort } from "../ports/external-services.js";
import {
  IdempotencyKeyStatus,
  type ChecklistIdempotencyRepository,
  type ChecklistRepository,
  type Clock,
  type ImportChecklistResult
} from "../ports/repositories.js";
import type { ChecklistAssetPort } from "../ports/external-services.js";

export interface ChecklistImportActor {
  readonly projectId: string;
  readonly projectSlug: string;
  readonly tokenId?: string;
}

export interface ImportChecklistCommand {
  readonly actor: ChecklistImportActor;
  readonly payload: unknown;
  readonly idempotencyKey?: string;
}

export interface ChecklistImportResponse {
  readonly id: string;
  readonly slug: string;
  readonly created: boolean;
  readonly itemCount: number;
  readonly keptResultCount: number;
  readonly resetResultCount: number;
  readonly checklistUrl: string;
  readonly feedbackUrl: string;
}

export interface ChecklistImportServiceDependencies {
  readonly checklists: ChecklistRepository;
  readonly idempotency: ChecklistIdempotencyRepository;
  readonly requirements: RequirementWritePort;
  readonly assets: ChecklistAssetPort;
  readonly clock: Clock;
  readonly webBaseUrl: string;
  readonly apiBaseUrl: string;
  readonly idempotencyTtlMs?: number;
  readonly idempotencyLockMs?: number;
}

export class ChecklistImportService {
  private readonly checklists: ChecklistRepository;
  private readonly idempotency: ChecklistIdempotencyRepository;
  private readonly requirements: RequirementWritePort;
  private readonly assets: ChecklistAssetPort;
  private readonly clock: Clock;
  private readonly webBaseUrl: string;
  private readonly apiBaseUrl: string;
  private readonly idempotencyTtlMs: number;
  private readonly idempotencyLockMs: number;

  public constructor(dependencies: ChecklistImportServiceDependencies) {
    this.checklists = dependencies.checklists;
    this.idempotency = dependencies.idempotency;
    this.requirements = dependencies.requirements;
    this.assets = dependencies.assets;
    this.clock = dependencies.clock;
    this.webBaseUrl = dependencies.webBaseUrl;
    this.apiBaseUrl = dependencies.apiBaseUrl;
    this.idempotencyTtlMs = dependencies.idempotencyTtlMs ?? 24 * 60 * 60 * 1000;
    this.idempotencyLockMs = dependencies.idempotencyLockMs ?? 5 * 60 * 1000;
  }

  public async importChecklist(
    command: ImportChecklistCommand
  ): Promise<ChecklistImportResponse> {
    const payload = parsePayload(command.payload);
    const contentHashes = payload.groups.map((group) =>
      group.items.map((item) => computeItemContentHash(item))
    );
    const requestHash = hashPayload(payload);
    const key = normalizeIdempotencyKey(command.idempotencyKey);
    let lockOwner: string | undefined;

    if (key !== undefined) {
      const reservation = await this.reserve(command.actor.projectId, key, requestHash);
      if (reservation.kind === "hit") {
        return reservation.response;
      }

      lockOwner = reservation.lockOwner;
    }

    try {
      const requirement = await this.requirements.upsertRequirement(
        command.actor.projectId,
        {
          key: payload.requirementKey,
          ...(payload.requirementTitle !== undefined
            ? { title: payload.requirementTitle }
            : {})
        }
      );

      const result = await this.checklists.importChecklist({
        projectId: command.actor.projectId,
        requirementId: requirement.id,
        payload,
        contentHashes,
        ...(command.actor.tokenId !== undefined
          ? { createdByTokenId: command.actor.tokenId }
          : {}),
        now: this.clock.now()
      });

      // 结构更新会级联删掉不再存在条目的结果与截图记录，
      // 对象存储没有级联，必须在这里补删，否则残留只增不减。
      await this.deleteOrphanedObjects(result);

      const response = this.toResponse(result, command.actor.projectSlug, payload.slug);

      if (key !== undefined) {
        const completed = await this.idempotency.markSucceeded(command.actor.projectId, key, {
          expectedLockOwner: requireLockOwner(lockOwner, key),
          responseChecklistId: result.checklistId,
          responseStatusCode: result.created ? 201 : 200,
          responseBody: response as unknown as JsonObject,
          now: this.clock.now()
        });

        if (!completed) {
          throw new ChecklistIdempotencyInProgressError(key);
        }
      }

      return response;
    } catch (error) {
      if (key !== undefined) {
        await this.idempotency.markFailed(
          command.actor.projectId,
          key,
          requireLockOwner(lockOwner, key),
          this.clock.now()
        );
      }
      throw error;
    }
  }

  private async reserve(
    projectId: string,
    key: string,
    requestHash: string
  ): Promise<
    | { readonly kind: "reserved"; readonly lockOwner: string }
    | { readonly kind: "hit"; readonly response: ChecklistImportResponse }
  > {
    const now = this.clock.now();
    const lockOwner = randomUUID();
    const existing = await this.idempotency.findByProjectAndKey(projectId, key);

    if (existing !== null && existing.expiresAt > now) {
      if (existing.requestHash !== null && existing.requestHash !== requestHash) {
        throw new ChecklistIdempotencyConflictError(key);
      }

      if (
        existing.status === IdempotencyKeyStatus.Succeeded &&
        existing.responseBody !== null
      ) {
        return {
          kind: "hit",
          response: existing.responseBody as unknown as ChecklistImportResponse
        };
      }

      if (
        existing.status === IdempotencyKeyStatus.InProgress &&
        existing.lockedUntil !== null &&
        existing.lockedUntil > now
      ) {
        throw new ChecklistIdempotencyInProgressError(key);
      }
    }

    const acquired = await this.idempotency.reserve({
      projectId,
      key,
      requestHash,
      lockOwner,
      lockedUntil: new Date(now.getTime() + this.idempotencyLockMs),
      expiresAt: new Date(now.getTime() + this.idempotencyTtlMs),
      now
    });

    // 读到的旧状态可能已被并发请求抢占，以原子占用的结果为准。
    if (!acquired) {
      throw new ChecklistIdempotencyInProgressError(key);
    }

    return { kind: "reserved", lockOwner };
  }

  private async deleteOrphanedObjects(result: ImportChecklistResult): Promise<void> {
    await Promise.all(
      result.orphanedScreenshots.map((screenshot) =>
        this.assets.removeStoredObjects({
          storageKey: screenshot.storageKey,
          ...(screenshot.thumbnailStorageKey !== undefined
            ? { thumbnailStorageKey: screenshot.thumbnailStorageKey }
            : {})
        })
      )
    );
  }

  private toResponse(
    result: ImportChecklistResult,
    projectSlug: string,
    slug: string
  ): ChecklistImportResponse {
    const path = `/projects/${encodeURIComponent(projectSlug)}/checklists/${encodeURIComponent(slug)}`;

    return {
      id: result.checklistId,
      slug,
      created: result.created,
      itemCount: result.itemCount,
      keptResultCount: result.keptResultCount,
      resetResultCount: result.resetResultCount,
      checklistUrl: `${this.webBaseUrl}${path}`,
      feedbackUrl: `${this.apiBaseUrl}/api/v1${path}/feedback`
    };
  }
}

function parsePayload(payload: unknown) {
  const parsed = checklistPushSchema.safeParse(payload);
  if (!parsed.success) {
    throw new ChecklistValidationError(
      "Checklist payload is invalid.",
      parsed.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message
      }))
    );
  }

  return parsed.data;
}

function hashPayload(payload: unknown): string {
  return createHash("sha256").update(JSON.stringify(payload), "utf8").digest("hex");
}

function normalizeIdempotencyKey(key: string | undefined): string | undefined {
  if (key === undefined) {
    return undefined;
  }

  const normalized = key.trim();
  if (normalized.length === 0) {
    return undefined;
  }

  if (normalized.length > 160) {
    throw new ChecklistValidationError("Idempotency key is too long.", [
      { field: "Idempotency-Key", message: "Key must be 160 characters or fewer." }
    ]);
  }

  return normalized;
}

function requireLockOwner(lockOwner: string | undefined, key: string): string {
  if (lockOwner === undefined) {
    throw new Error(`Checklist idempotency key ${key} was not reserved by this request.`);
  }

  return lockOwner;
}
