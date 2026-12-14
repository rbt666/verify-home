import type {
  ChecklistField,
  ChecklistItemResultStatus,
  ChecklistStatus,
  JsonObject
} from "@verify-home/shared";

export interface Checklist {
  readonly roundId: string;
  readonly id: string;
  readonly projectId: string;
  readonly requirementId: string;
  readonly slug: string;
  readonly title: string;
  readonly eyebrow?: string;
  readonly lede?: string;
  readonly tally?: JsonObject;
  readonly banner?: JsonObject;
  readonly footer?: JsonObject;
  readonly status: ChecklistStatus;
  readonly submittedAt?: Date;
  readonly submittedByUserId?: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface ChecklistItemResult {
  readonly id: string;
  readonly itemId: string;
  readonly status: ChecklistItemResultStatus;
  readonly note?: string;
  /** 条目内容变更后，旧记录可能已经对不上新的动作/期望。 */
  readonly staleNote: boolean;
  readonly lastEditedByUserId?: string;
  readonly lastEditedByDisplayName?: string;
  readonly version: number;
  readonly updatedAt: Date;
}

export interface ChecklistItem {
  readonly id: string;
  readonly key: string;
  readonly itemIndex: number;
  readonly title: string;
  readonly path?: string;
  readonly fields: readonly ChecklistField[];
  readonly needsScreenshot: boolean;
  readonly contentHash: string;
  readonly result: ChecklistItemResult;
}

export interface ChecklistGroup {
  readonly id: string;
  readonly key: string;
  readonly groupIndex: number;
  readonly title: string;
  readonly risk?: string;
  readonly whenLabel?: string;
  readonly note?: string;
  readonly layout: string;
  readonly items: readonly ChecklistItem[];
}

export interface ChecklistDetail extends Checklist {
  readonly groups: readonly ChecklistGroup[];
}

/** item -> checklist -> project 的反查结果，写接口据此做成员校验。 */
export interface ChecklistItemContext {
  readonly itemId: string;
  readonly resultId: string;
  readonly checklistId: string;
  readonly projectId: string;
  readonly needsScreenshot: boolean;
}
