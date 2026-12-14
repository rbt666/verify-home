import { includeInFeedback } from "@verify-home/shared";
import type { ChecklistDetail, ChecklistResult, UpdateChecklistResultInput } from "../../../web/src/features/checklist/types";
import type { FetchLike } from "../../../web/src/lib/api-client/client";
import { translate } from "../../../web/src/lib/locale";
import { fingerprint, fingerprintItem, parseChecklistFile, type ChecklistFile } from "./checklist-file";
import { GitHubError, type GitHubRepository } from "./repository";

interface SavedScreenshot {
  readonly path: string;
  readonly sha: string;
  readonly contentType: string;
}

interface SavedResult {
  readonly status: ChecklistResult["status"];
  readonly note?: string;
  readonly staleNote: boolean;
  readonly version: number;
  readonly updatedAt: string;
  /** Fingerprint of the item text this result is about. */
  readonly item: string;
  readonly screenshots: readonly SavedScreenshot[];
}

type Results = Readonly<Record<string, SavedResult>>;

/** results.json, written when the review is handed back. */
interface ResultsFile {
  readonly roundId?: string;
  readonly checklist: string;
  readonly submittedAt: string;
  readonly results: Results;
}

/** Results that were not handed back yet. They stay in this browser. */
interface Draft {
  readonly base?: string;
  readonly sending?: string;
  readonly savedAt: string;
  readonly results: Results;
}

interface Loaded {
  readonly source: string;
  readonly file: ChecklistFile;
  readonly checklist: string;
  readonly items: ReadonlyMap<string, string>;
}

const IMAGE_EXTENSIONS: Readonly<Record<string, string>> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const FAR_FUTURE = "2999-01-01T00:00:00.000Z";

/** Answers the requests of the checklist interface from files in a GitHub repository. */
export class GitHubChecklistStore {
  private readonly folder: string;
  private readonly draftKey: string;
  private readonly images = new Map<string, Promise<string | undefined>>();
  private loaded: Loaded | undefined;
  private submitted: ResultsFile | undefined;
  private delivered = false;
  private feedbackText: string | undefined;
  private base = "";
  private conflict: string | undefined;

  /** A stale draft must not be silently discarded or used as the new baseline. */
  get conflictingDraft(): string | undefined {
    return this.conflict;
  }

  discardConflict(): void {
    if (this.conflict && this.storage.getItem(this.draftKey) === this.conflict) {
      this.storage.removeItem(this.draftKey);
    }
  }

  constructor(
    private readonly repository: GitHubRepository,
    private readonly slug: string,
    private readonly storage: Pick<Storage, "getItem" | "setItem" | "removeItem"> = localStorage
  ) {
    this.folder = `checklists/${slug}`;
    this.draftKey = `verify-home:draft:${repository.name.toLowerCase()}/${slug}`;
  }

  readonly fetch: FetchLike = async (input, init) => {
    try {
      const path = new URL(input).pathname;
      const method = init?.method ?? "GET";
      if (method === "GET") return Response.json(await this.load());
      if (path.endsWith("/submit")) return Response.json({ submittedAt: await this.handBack() });
      if (method === "DELETE") {
        await this.deleteScreenshot(decodeURIComponent(path.split("/").at(-1)!));
        return new Response(null, { status: 204 });
      }
      const key = decodeURIComponent(/\/checklist-items\/([^/]+)\//u.exec(path)![1]!);
      if (path.endsWith("/screenshots")) {
        return Response.json(await this.addScreenshot(key, (init!.body as FormData).get("file") as File));
      }
      return Response.json(this.update(key, JSON.parse(String(init!.body)) as UpdateChecklistResultInput));
    } catch (error) {
      return failure(error);
    }
  };

  private async load(): Promise<ChecklistDetail> {
    const head = await this.repository.head();
    const [checklist, results, feedback] = await Promise.all([
      this.repository.read(`${this.folder}/checklist.json`, head.oid),
      this.repository.read(`${this.folder}/results.json`, head.oid),
      this.repository.read(`${this.folder}/feedback.json`, head.oid)
    ]);
    if (checklist === undefined) {
      throw new GitHubError(404, translate(`仓库里没有验收单“${this.slug}”，或者令牌看不到这个仓库。`, `There is no checklist "${this.slug}" in this repository, or the token cannot see the repository.`));
    }
    const file = parseChecklistFile(checklist.text);
    const items = new Map<string, string>();
    for (const item of file.groups.flatMap((group) => group.items)) {
      items.set(item.key, await fingerprintItem(item));
    }
    this.loaded = { source: checklist.text, file, checklist: await fingerprint(checklist.text), items };
    this.submitted = results === undefined ? undefined : (JSON.parse(results.text) as ResultsFile);

    this.feedbackText = feedback?.text;
    const marker = feedbackMarker(this.feedbackText);
    this.delivered = !!this.submitted && !!marker?.submittedAt &&
      marker.submittedAt === this.submitted.submittedAt && marker.roundId === this.submitted.roundId;
    this.base = results ? await fingerprint(results.text) : "";
    this.conflict = undefined;
    const draft = this.draft();
    if (draft && this.delivered && draft.sending === this.base) {
      // The commit landed but the response never reached this browser.
      this.storage.removeItem(this.draftKey);
    } else if (draft && (draft.base ?? "") !== this.base) {
      // Legacy drafts have no reliable baseline. Offer export instead of trusting device clocks.
      this.conflict = this.storage.getItem(this.draftKey) ?? undefined;
      throw changed();
    }
    return this.detail();
  }

  private async detail(): Promise<ChecklistDetail> {
    const { file, checklist } = this.current();
    const results = this.results();
    const submittedAt =
      this.delivered && this.draft() === undefined && this.submitted?.checklist === checklist ? this.submitted.submittedAt : undefined;
    return {
      id: this.slug,
      slug: this.slug,
      title: file.title,
      ...(file.eyebrow !== undefined ? { eyebrow: file.eyebrow } : {}),
      ...(file.lede !== undefined ? { lede: file.lede } : {}),
      ...(file.banner !== undefined ? { banner: file.banner } : {}),
      ...(file.footer !== undefined ? { footer: file.footer } : {}),
      status: "active",
      updatedAt: new Date().toISOString(),
      ...(submittedAt !== undefined ? { submittedAt } : {}),
      groups: await Promise.all(
        file.groups.map(async (group) => ({
          ...group,
          id: group.key,
          items: await Promise.all(
            group.items.map(async (item) => ({
              ...item,
              id: item.key,
              result: toResult(results[item.key]!),
              screenshots: (await Promise.all(results[item.key]!.screenshots.map((saved) => this.showScreenshot(saved)))).filter(
                (screenshot) => screenshot !== undefined
              )
            }))
          )
        }))
      )
    };
  }

  private update(key: string, patch: UpdateChecklistResultInput): ChecklistResult {
    const { note: previousNote, ...previous } = this.result(key);
    if (patch.version !== previous.version) throw changed();
    const note = patch.note === undefined ? previousNote : patch.note || undefined;
    return toResult(
      this.save(key, {
        ...previous,
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(note !== undefined ? { note } : {}),
        staleNote: note !== undefined && note === previousNote ? previous.staleNote : false,
        version: previous.version + 1,
        updatedAt: new Date().toISOString()
      })
    );
  }

  private async addScreenshot(key: string, file: File) {
    const extension = IMAGE_EXTENSIONS[file.type];
    if (extension === undefined || file.size > MAX_IMAGE_BYTES) {
      throw new GitHubError(422, translate("只支持 10 MB 以内的 PNG、JPEG、WebP 图片。", "Use a PNG, JPEG or WebP image up to 10 MB."));
    }
    const path = `${this.folder}/screenshots/${crypto.randomUUID()}.${extension}`;
    const sha = await this.repository.write(path, file, `Add a screenshot to ${this.slug}`);
    const screenshot = { path, sha, contentType: file.type };
    this.images.set(path, Promise.resolve(URL.createObjectURL(file)));
    // Read again: other changes may have been saved during the upload.
    const result = this.result(key);
    this.save(key, { ...result, screenshots: [...result.screenshots, screenshot] });
    return this.showScreenshot(screenshot);
  }

  private async deleteScreenshot(path: string): Promise<void> {
    const entry = Object.entries(this.results()).find(([, result]) => result.screenshots.some((saved) => saved.path === path));
    const screenshot = entry?.[1].screenshots.find((saved) => saved.path === path);
    if (entry === undefined || screenshot === undefined) return;
    await this.repository.remove(path, screenshot.sha, `Remove a screenshot from ${this.slug}`);
    const result = this.result(entry[0]);
    this.save(entry[0], { ...result, screenshots: result.screenshots.filter((saved) => saved.path !== path) });
  }

  private async handBack(): Promise<string> {
    const { source, checklist } = this.current();
    let draft = this.storage.getItem(this.draftKey);
    const base = this.base;
    const submittedAt = new Date().toISOString();
    const feedbackText = this.feedbackText;
    // Older scripts did not supply a round id. Upgrade on the first successful handoff.
    const roundId = feedbackMarker(feedbackText)?.roundId ?? crypto.randomUUID();
    const results: ResultsFile = { checklist, roundId, submittedAt, results: this.results() };
    const text = json(results);
    const nextBase = await fingerprint(text);
    const nextFeedback = json({ ...this.feedback(submittedAt, results.results), roundId });
    const files = {
      [`${this.folder}/results.json`]: text,
      [`${this.folder}/feedback.json`]: nextFeedback
    };
    for (let attempt = 0; ; attempt++) {
      const head = await this.repository.head();
      const [latest, previous, marker] = await Promise.all([
        this.repository.read(`${this.folder}/checklist.json`, head.oid),
        this.repository.read(`${this.folder}/results.json`, head.oid),
        this.repository.read(`${this.folder}/feedback.json`, head.oid)
      ]);
      if (latest?.text !== source || marker?.text !== feedbackText || (previous ? await fingerprint(previous.text) : "") !== base ||
          this.storage.getItem(this.draftKey) !== draft) throw changed();
      if (draft !== null && attempt === 0) {
        draft = JSON.stringify({ ...JSON.parse(draft), sending: nextBase });
        this.storage.setItem(this.draftKey, draft);
      }
      try {
        await this.repository.commit(head, `Hand back ${this.slug}`, files);
        break;
      } catch (error) {
        // An unrelated commit can move the branch. Revalidate our files before retrying.
        const currentHead = await this.repository.head().catch(() => undefined);
        if (!currentHead || currentHead.oid === head.oid) throw error;
        const published = await this.repository.read(`${this.folder}/results.json`, currentHead.oid);
        if (published?.text === text) {
          const sent = await this.repository.read(`${this.folder}/feedback.json`, currentHead.oid);
          if (sent?.text === files[`${this.folder}/feedback.json`]) break;
          throw changed();
        }
        if (attempt > 0) throw changed();
      }
    }
    this.feedbackText = nextFeedback;
    this.delivered = true;
    this.submitted = results;
    this.base = nextBase;
    const current = this.draft();
    if (this.storage.getItem(this.draftKey) !== draft) {
      if (current?.base === base) this.storage.setItem(this.draftKey, JSON.stringify({ ...current, base: nextBase }));
      throw changed();
    }
    this.storage.removeItem(this.draftKey);
    return submittedAt;
  }

  /** Same shape as the server's feedback, with screenshot paths instead of links. */
  private feedback(submittedAt: string, results: Results) {
    const { file } = this.current();
    const counts = { pending: 0, passed: 0, failed: 0, skipped: 0 };
    const items = [];
    for (const group of file.groups) {
      for (const item of group.items) {
        const { status, note, staleNote, screenshots } = results[item.key]!;
        counts[status] += 1;
        if (!includeInFeedback(status, note, screenshots.length)) continue;
        items.push({
          groupKey: group.key,
          groupTitle: group.title,
          ...(group.risk !== undefined ? { risk: group.risk } : {}),
          key: item.key,
          title: item.title,
          ...(item.path !== undefined ? { path: item.path } : {}),
          status,
          ...(note !== undefined ? { note } : {}),
          staleNote,
          screenshots: screenshots.map(({ path, contentType }) => ({ path, contentType }))
        });
      }
    }
    return { slug: this.slug, title: file.title, submittedAt, counts, items };
  }

  /** Every item of the current checklist; items whose text changed are pending again. */
  private results(): Results {
    const draft = this.draft();
    if (draft && (draft.base ?? "") !== this.base) throw changed();
    const saved = draft?.results ?? this.submitted?.results ?? {};
    return Object.fromEntries(
      [...this.current().items].map(([key, item]): [string, SavedResult] => {
        const result = saved[key];
        if (result === undefined) {
          return [key, { status: "pending", staleNote: false, version: 0, updatedAt: new Date().toISOString(), item, screenshots: [] }];
        }
        return [
          key,
          result.item === item
            ? result
            : { ...result, item, status: "pending", staleNote: result.note !== undefined, version: result.version + 1 }
        ];
      })
    );
  }

  private result(key: string): SavedResult {
    const result = this.results()[key];
    if (result === undefined) throw changed();
    return result;
  }

  private save(key: string, result: SavedResult): SavedResult {
    const draft: Draft = { base: this.base, savedAt: new Date().toISOString(), results: { ...this.results(), [key]: result } };
    this.storage.setItem(this.draftKey, JSON.stringify(draft));
    return result;
  }

  private draft(): Draft | undefined {
    const saved = this.storage.getItem(this.draftKey);
    return saved === null ? undefined : (JSON.parse(saved) as Draft);
  }

  private async showScreenshot({ path, contentType }: SavedScreenshot) {
    if (!this.images.has(path)) {
      this.images.set(
        path,
        this.repository.readBlob(path).then((blob) => blob && URL.createObjectURL(new Blob([blob], { type: contentType })))
      );
    }
    const url = await this.images.get(path);
    return url === undefined ? undefined : { id: path, url, originalUrl: url, contentType, expiresAt: FAR_FUTURE };
  }

  private current(): Loaded {
    if (this.loaded === undefined) throw changed();
    return this.loaded;
  }
}

function toResult({ item: _item, screenshots: _screenshots, ...result }: SavedResult): ChecklistResult {
  return { ...result, ...(result.version > 0 ? { lastEditedBy: translate("你", "you") } : {}) };
}

function changed(): GitHubError {
  return new GitHubError(409, translate("验收单已更新。", "The checklist was updated."));
}

function feedbackMarker(text?: string): { submittedAt?: string; roundId?: string } | undefined {
  if (!text) return undefined;
  try {
    const value = JSON.parse(text);
    if (value?.roundId !== undefined && (typeof value.roundId !== "string" || !value.roundId)) return undefined;
    return value;
  } catch {
    return undefined;
  }
}

function json(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

const ERROR_CODES: Readonly<Record<number, string>> = { 401: "UNAUTHORIZED", 403: "FORBIDDEN" };

function failure(error: unknown): Response {
  const status = error instanceof GitHubError ? error.status : 500;
  const message = (error instanceof Error ? error.message : String(error)).slice(0, 500);
  return Response.json({ error: { code: ERROR_CODES[status] ?? "INTERNAL_ERROR", message } }, { status });
}
