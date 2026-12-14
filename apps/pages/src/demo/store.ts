import { includeInFeedback } from "@verify-home/shared";
import type {
  ChecklistDetail,
  ChecklistItem,
  ChecklistResult,
  ChecklistScreenshot,
  UpdateChecklistResultInput
} from "../../../web/src/features/checklist/types";
import type { FetchLike } from "../../../web/src/lib/api-client/client";
import { translate, type Locale } from "../../../web/src/lib/locale";
import { demoGroups } from "./content";

interface ItemState {
  result: ChecklistResult;
  screenshots: ChecklistScreenshot[];
  reopened: boolean;
}

const FAR_FUTURE = "2999-01-01T00:00:00.000Z";

/**
 * Stands in for the server: keeps the demo checklist in memory and answers the
 * same requests as the real API, following the same rules for a second round.
 */
export class DemoStore {
  private readonly items = new Map<string, ItemState>();
  private readonly listeners = new Set<() => void>();
  private submittedAt: string | undefined;
  private screenshotCount = 0;
  round = 1;
  revision = 0;
  locale: Locale = "en";

  constructor() {
    for (const item of demoGroups("en", 1, () => false).flatMap((group) => group.items)) {
      this.items.set(item.key, {
        result: { status: "pending", staleNote: false, version: 0, updatedAt: new Date().toISOString() },
        screenshots: [],
        reopened: false
      });
    }
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  get submitted(): boolean {
    return this.submittedAt !== undefined;
  }

  statusOf(key: string): ChecklistResult["status"] {
    return this.item(key).result.status;
  }

  /** What the agent does after a hand-back: failed items are reopened, the others keep their result. */
  startNextRound(): void {
    for (const state of this.items.values()) {
      if (state.result.status === "failed") {
        state.reopened = true;
        state.screenshots = [];
        state.result = {
          ...state.result,
          status: "pending",
          staleNote: state.result.note !== undefined,
          version: state.result.version + 1
        };
      }
    }
    this.round += 1;
    this.submittedAt = undefined;
    this.changed();
  }

  detail(): ChecklistDetail {
    const pick = (zh: string, en: string) => (this.locale === "zh" ? zh : en);
    return {
      id: "demo",
      slug: "checkout",
      title: pick("结账页：发布前验收", "Checkout page: before release"),
      eyebrow: pick(`第 ${this.round} 轮`, `Round ${this.round}`),
      lede:
        this.round === 1
          ? pick("测试都通过了。这三项需要你亲自看一眼。", "All tests pass. These three need a human.")
          : pick("你说没通过的已经修好。其余结果都保留着，只看重新打开的就行。", "What you reported is fixed. Other results are kept, so only check what was reopened."),
      status: "active",
      updatedAt: new Date().toISOString(),
      ...(this.submittedAt !== undefined ? { submittedAt: this.submittedAt } : {}),
      groups: demoGroups(this.locale, this.round, (key) => this.item(key).reopened).map((group) => ({
        ...group,
        id: group.key,
        layout: "card" as const,
        items: group.items.map(
          (item): ChecklistItem => ({
            ...item,
            id: item.key,
            needsScreenshot: false,
            result: this.item(item.key).result,
            screenshots: this.item(item.key).screenshots
          })
        )
      }))
    };
  }

  /** Same shape as GET …/checklists/:slug/feedback. */
  feedback() {
    const detail = this.detail();
    const counts = { pending: 0, passed: 0, failed: 0, skipped: 0 };
    const items = [];
    for (const group of detail.groups) {
      for (const { key, title, result, screenshots } of group.items) {
        counts[result.status] += 1;
        if (!includeInFeedback(result.status, result.note, screenshots.length)) continue;
        items.push({
          risk: group.risk,
          key,
          title,
          status: result.status,
          ...(result.note ? { note: result.note } : {}),
          screenshots: screenshots.length
        });
      }
    }
    return { slug: detail.slug, submittedAt: this.submittedAt ?? null, counts, items };
  }

  readonly fetch: FetchLike = async (input, init) => {
    const path = new URL(input).pathname;
    const method = init?.method ?? "GET";
    const itemKey = /\/checklist-items\/([^/]+)\//u.exec(path)?.[1];

    if (method === "GET") {
      return Response.json(this.detail());
    }
    if (path.endsWith("/submit")) {
      this.submittedAt = new Date().toISOString();
      this.changed();
      return Response.json({ submittedAt: this.submittedAt });
    }

    this.submittedAt = undefined;
    if (method === "DELETE") {
      const id = path.split("/").at(-1);
      for (const state of this.items.values()) {
        state.screenshots = state.screenshots.filter((screenshot) => screenshot.id !== id);
      }
      this.changed();
      return new Response(null, { status: 204 });
    }

    const state = this.item(itemKey ?? "");
    if (path.endsWith("/screenshots")) {
      const file = (init?.body as FormData).get("file") as File;
      const url = URL.createObjectURL(file);
      const screenshot = {
        id: `screenshot-${++this.screenshotCount}`,
        url,
        originalUrl: url,
        contentType: file.type,
        expiresAt: FAR_FUTURE
      };
      state.screenshots = [...state.screenshots, screenshot];
      this.changed();
      return Response.json(screenshot);
    }

    const patch = JSON.parse(String(init?.body)) as UpdateChecklistResultInput;
    const { note: previousNote, ...previous } = state.result;
    const note = patch.note === undefined ? previousNote : patch.note || undefined;
    state.result = {
      ...previous,
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(note !== undefined ? { note } : {}),
      staleNote: patch.note === undefined || patch.note === previousNote ? previous.staleNote : false,
      lastEditedBy: translate("你", "you"),
      version: previous.version + 1,
      updatedAt: new Date().toISOString()
    };
    this.changed();
    return Response.json(state.result);
  };

  private item(key: string): ItemState {
    const state = this.items.get(key);
    if (state === undefined) {
      throw new Error(`Unknown demo item: ${key}`);
    }
    return state;
  }

  private changed(): void {
    this.revision += 1;
    this.listeners.forEach((listener) => listener());
  }
}
