import {
  ChecklistItemResultStatus,
  ChecklistItemResultStatusValues,
  CHECKLIST_LIMITS
} from "@verify-home/shared";

import type { ScreenshotAsset } from "../../asset/domain/index.js";
import type {
  ChecklistDetail,
  ChecklistItemContext,
  ChecklistItemResult
} from "../domain/entities.js";
import {
  ChecklistItemNotFoundError,
  ChecklistNotFoundError,
  ChecklistScreenshotNotFoundError,
  ChecklistValidationError,
  ChecklistVersionConflictError
} from "../domain/errors.js";
import type {
  ChecklistAssetPort,
  ProjectPermissionPort
} from "../ports/external-services.js";
import type {
  ChecklistRepository,
  Clock,
  TransactionPort
} from "../ports/repositories.js";

export interface ChecklistViewer {
  readonly userId: string;
}

export interface ChecklistScreenshotView {
  readonly id: string;
  readonly url: string;
  readonly originalUrl: string;
  readonly contentType: string;
  readonly width?: number;
  readonly height?: number;
  readonly expiresAt: Date;
}

export interface ChecklistDetailView {
  readonly checklist: ChecklistDetail;
  /** resultId -> 截图列表。 */
  readonly screenshots: ReadonlyMap<string, readonly ChecklistScreenshotView[]>;
}

export interface UpdateResultCommand {
  readonly itemId: string;
  readonly viewer: ChecklistViewer;
  readonly version: number;
  readonly status?: string;
  readonly note?: string | null;
}

export interface UploadScreenshotCommand {
  readonly itemId: string;
  readonly viewer: ChecklistViewer;
  readonly originalFilename?: string;
  readonly contentType: string;
  readonly body: Uint8Array | ArrayBuffer;
}

export interface ChecklistFeedbackItem {
  readonly groupKey: string;
  readonly groupTitle: string;
  readonly risk?: string;
  readonly key: string;
  readonly title: string;
  readonly path?: string;
  readonly status: ChecklistItemResultStatus;
  readonly note?: string;
  readonly staleNote: boolean;
  readonly screenshots: readonly ChecklistScreenshotView[];
}

export interface ChecklistFeedback {
  readonly slug: string;
  readonly title: string;
  readonly submittedAt?: Date;
  readonly counts: Readonly<Record<ChecklistItemResultStatus, number>>;
  readonly items: readonly ChecklistFeedbackItem[];
}

export interface ChecklistServiceDependencies {
  readonly checklists: ChecklistRepository;
  readonly assets: ChecklistAssetPort;
  readonly permissions: ProjectPermissionPort;
  readonly clock: Clock;
  readonly transaction: TransactionPort;
}

export class ChecklistService {
  private readonly checklists: ChecklistRepository;
  private readonly assets: ChecklistAssetPort;
  private readonly permissions: ProjectPermissionPort;
  private readonly clock: Clock;
  private readonly transaction: TransactionPort;

  public constructor(dependencies: ChecklistServiceDependencies) {
    this.checklists = dependencies.checklists;
    this.assets = dependencies.assets;
    this.permissions = dependencies.permissions;
    this.clock = dependencies.clock;
    this.transaction = dependencies.transaction;
  }

  public async getDetail(
    projectId: string,
    slug: string,
    viewer: ChecklistViewer
  ): Promise<ChecklistDetailView> {
    await this.permissions.assertCanViewProject(viewer.userId, projectId);
    const checklist = await this.requireChecklist(projectId, slug);
    const resultIds = collectResultIds(checklist);
    const screenshots = await this.loadScreenshots(resultIds, viewer);

    return { checklist, screenshots };
  }

  public async updateResult(
    command: UpdateResultCommand
  ): Promise<ChecklistItemResult> {
    const context = await this.requireItemContext(command.itemId);
    await this.permissions.assertCanReview(command.viewer.userId, context.projectId);

    const status = parseStatus(command.status);
    const note = normalizeNote(command.note);

    if (status === undefined && note === undefined) {
      throw new ChecklistValidationError("Nothing to update.", [
        { message: "Provide status or note." }
      ]);
    }

    const updated = await this.transaction.run(async () => {
      const now = this.clock.now();
      const result = await this.checklists.updateResult({
        itemId: command.itemId,
        expectedVersion: command.version,
        ...(status !== undefined ? { status } : {}),
        ...(note !== undefined ? { note } : {}),
        userId: command.viewer.userId,
        now
      });

      if (result !== null) {
        // 有人改了结论，上一轮的「已跑完」不再成立。
        await this.checklists.clearSubmission(context.checklistId, now);
      }

      return result;
    });

    if (updated === null) {
      const current = await this.checklists.findResultByItemId(command.itemId);
      throw new ChecklistVersionConflictError(command.itemId, current?.version ?? 0);
    }

    return updated;
  }

  public async uploadScreenshot(
    command: UploadScreenshotCommand
  ): Promise<ChecklistScreenshotView> {
    const context = await this.requireItemContext(command.itemId);
    await this.permissions.assertCanReview(command.viewer.userId, context.projectId);

    const stored = await this.transaction.run(async () => {
      const storedScreenshot = await this.assets.storeScreenshot({
        projectId: context.projectId,
        owner: { kind: "checklist-result", checklistItemResultId: context.resultId },
        ...(command.originalFilename !== undefined
          ? { originalFilename: command.originalFilename }
          : {}),
        contentType: command.contentType,
        body: command.body
      });

      await this.checklists.clearSubmission(context.checklistId, this.clock.now());
      return storedScreenshot;
    });

    const view = await this.toScreenshotView(stored.asset, command.viewer);
    return view.screenshot;
  }

  public async deleteScreenshot(
    assetId: string,
    viewer: ChecklistViewer
  ): Promise<void> {
    const asset = await this.assets.getAsset(assetId);
    // 只允许删验收截图；PreviewRun 的截图不归这个接口管。
    if (asset === null || asset.checklistItemResultId === undefined) {
      throw new ChecklistScreenshotNotFoundError(assetId);
    }

    await this.permissions.assertCanReview(viewer.userId, asset.projectId);
    await this.assets.deleteAsset(asset);

    const checklistId = await this.checklists.findChecklistIdByResultId(
      asset.checklistItemResultId
    );
    if (checklistId !== null) {
      await this.checklists.clearSubmission(checklistId, this.clock.now());
    }
  }

  public async submit(
    projectId: string,
    slug: string,
    viewer: ChecklistViewer
  ): Promise<Date> {
    const checklist = await this.requireChecklist(projectId, slug);
    await this.permissions.assertCanReview(viewer.userId, projectId);

    const submittedAt = this.clock.now();
    await this.checklists.markSubmitted(checklist.id, viewer.userId, submittedAt);

    return submittedAt;
  }

  /**
   * agent 侧反馈。返回所有非 passed 的项与所有带记录的项：
   * failed 是要修的，pending 是人还没跑到的，两者不能混为一谈。
   */
  public async getFeedback(
    projectId: string,
    slug: string,
    viewer: { readonly tokenId?: string }
  ): Promise<ChecklistFeedback> {
    const checklist = await this.requireChecklist(projectId, slug);

    const counts: Record<ChecklistItemResultStatus, number> = {
      [ChecklistItemResultStatus.Pending]: 0,
      [ChecklistItemResultStatus.Passed]: 0,
      [ChecklistItemResultStatus.Failed]: 0,
      [ChecklistItemResultStatus.Skipped]: 0
    };
    const included: {
      resultId: string;
      body: Omit<ChecklistFeedbackItem, "screenshots">;
    }[] = [];

    for (const group of checklist.groups) {
      for (const item of group.items) {
        counts[item.result.status] += 1;

        const hasNote = item.result.note !== undefined;
        if (item.result.status === ChecklistItemResultStatus.Passed && !hasNote) {
          continue;
        }

        included.push({
          resultId: item.result.id,
          body: {
            groupKey: group.key,
            groupTitle: group.title,
            ...(group.risk !== undefined ? { risk: group.risk } : {}),
            key: item.key,
            title: item.title,
            ...(item.path !== undefined ? { path: item.path } : {}),
            status: item.result.status,
            ...(item.result.note !== undefined ? { note: item.result.note } : {}),
            staleNote: item.result.staleNote
          }
        });
      }
    }

    // 只取要返回条目的截图，passed 且无记录项的签名纯粹是浪费。
    const screenshots = await this.loadScreenshots(
      included.map((entry) => entry.resultId),
      {
        projectId,
        ...(viewer.tokenId !== undefined ? { tokenId: viewer.tokenId } : {})
      }
    );

    return {
      slug: checklist.slug,
      title: checklist.title,
      ...(checklist.submittedAt !== undefined ? { submittedAt: checklist.submittedAt } : {}),
      counts,
      items: included.map((entry) => ({
        ...entry.body,
        screenshots: screenshots.get(entry.resultId) ?? []
      }))
    };
  }

  private async requireChecklist(
    projectId: string,
    slug: string
  ): Promise<ChecklistDetail> {
    const checklist = await this.checklists.findDetailByProjectAndSlug(projectId, slug);
    if (checklist === null) {
      throw new ChecklistNotFoundError(slug);
    }

    return checklist;
  }

  private async requireItemContext(itemId: string): Promise<ChecklistItemContext> {
    const context = await this.checklists.findItemContext(itemId);
    if (context === null) {
      throw new ChecklistItemNotFoundError(itemId);
    }

    return context;
  }

  private async loadScreenshots(
    resultIds: readonly string[],
    viewer: { readonly userId?: string; readonly tokenId?: string; readonly projectId?: string }
  ): Promise<Map<string, ChecklistScreenshotView[]>> {
    const assets = await this.assets.getAssetsByChecklistItemResults(resultIds);
    const grouped = new Map<string, ChecklistScreenshotView[]>();
    const views = await Promise.all(
      assets
        .filter((asset) => asset.checklistItemResultId !== undefined)
        .map((asset) => this.toScreenshotView(asset, viewer))
    );

    for (const view of views) {
      const bucket = grouped.get(view.resultId);
      if (bucket === undefined) {
        grouped.set(view.resultId, [view.screenshot]);
      } else {
        bucket.push(view.screenshot);
      }
    }

    return grouped;
  }

  private async toScreenshotView(
    asset: ScreenshotAsset,
    viewer: { readonly userId?: string; readonly tokenId?: string; readonly projectId?: string }
  ): Promise<{ resultId: string; screenshot: ChecklistScreenshotView }> {
    const signed = await this.assets.signAsset(asset, {
      ...(viewer.userId !== undefined ? { userId: viewer.userId } : {}),
      ...(viewer.tokenId !== undefined ? { tokenId: viewer.tokenId } : {}),
      projectId: asset.projectId
    });

    return {
      resultId: asset.checklistItemResultId!,
      screenshot: {
        id: signed.assetId,
        url: signed.url,
        originalUrl: signed.originalUrl,
        contentType: signed.contentType,
        ...(signed.width !== undefined ? { width: signed.width } : {}),
        ...(signed.height !== undefined ? { height: signed.height } : {}),
        expiresAt: signed.expiresAt
      }
    };
  }
}

function collectResultIds(checklist: ChecklistDetail): string[] {
  return checklist.groups.flatMap((group) => group.items.map((item) => item.result.id));
}

function parseStatus(value: string | undefined): ChecklistItemResultStatus | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (!ChecklistItemResultStatusValues.includes(value as ChecklistItemResultStatus)) {
    throw new ChecklistValidationError("Result status is invalid.", [
      {
        field: "status",
        message: `status must be one of ${ChecklistItemResultStatusValues.join(", ")}`
      }
    ]);
  }

  return value as ChecklistItemResultStatus;
}

function normalizeNote(note: string | null | undefined): string | null | undefined {
  if (note === undefined) {
    return undefined;
  }

  if (note === null) {
    return null;
  }

  const trimmed = note.trim();
  if (trimmed.length === 0) {
    return null;
  }

  if (trimmed.length > CHECKLIST_LIMITS.resultNoteMaxLength) {
    throw new ChecklistValidationError("Result note is too long.", [
      {
        field: "note",
        message: `note must be ${CHECKLIST_LIMITS.resultNoteMaxLength} characters or fewer.`
      }
    ]);
  }

  return trimmed;
}
