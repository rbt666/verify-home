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
  readonly checklist: string;
  readonly submittedAt: string;
  readonly results: Results;
}

/** Results that were not handed back yet. They stay in this browser. */
interface Draft {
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
    const [checklist, results] = await Promise.all([
      this.repository.read(`${this.folder}/checklist.json`),
      this.repository.read(`${this.folder}/results.json`)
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

    const draft = this.draft();
    // Handed back from another device after this browser saved its draft.
    if (draft !== undefined && this.submitted !== undefined && this.submitted.submittedAt > draft.savedAt) {
      this.storage.removeItem(this.draftKey);
    }
    return this.detail();
  }

  private async detail(): Promise<ChecklistDetail> {
    const { file, checklist } = this.current();
    const results = this.results();
    const submittedAt =
      this.draft() === undefined && this.submitted?.checklist === checklist ? this.submitted.submittedAt : undefined;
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
    // The feedback file comes first: the agent replaces it with every push, so a push that
    // happens from here on makes the final write fail instead of being overwritten.
    const feedback = await this.repository.read(`${this.folder}/feedback.json`);
    const [latest, previous] = await Promise.all([
      this.repository.read(`${this.folder}/checklist.json`),
      this.repository.read(`${this.folder}/results.json`)
    ]);
    if (latest?.text !== source) throw changed();

    const draft = this.storage.getItem(this.draftKey);
    const submittedAt = new Date().toISOString();
    const results: ResultsFile = { checklist, submittedAt, results: this.results() };
    const message = `Hand back ${this.slug}`;
    await this.repository.write(`${this.folder}/results.json`, json(results), message, previous?.sha);
    await this.repository.write(`${this.folder}/feedback.json`, json(this.feedback(submittedAt)), message, feedback?.sha);
    this.submitted = results;
    // Something was changed while handing back: keep it and show that it is not handed back yet.
    if (this.storage.getItem(this.draftKey) !== draft) throw changed();
    this.storage.removeItem(this.draftKey);
    return submittedAt;
  }

  /** Same shape as the server's feedback, with screenshot paths instead of links. */
  private feedback(submittedAt: string) {
    const { file } = this.current();
    const results = this.results();
    const counts = { pending: 0, passed: 0, failed: 0, skipped: 0 };
    const items = [];
    for (const group of file.groups) {
      for (const item of group.items) {
        const { status, note, staleNote, screenshots } = results[item.key]!;
        counts[status] += 1;
        if (status === "passed" && note === undefined) continue;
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
    const saved = this.draft()?.results ?? this.submitted?.results ?? {};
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
    const draft: Draft = { savedAt: new Date().toISOString(), results: { ...this.results(), [key]: result } };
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

function json(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

const ERROR_CODES: Readonly<Record<number, string>> = { 401: "UNAUTHORIZED", 403: "FORBIDDEN" };

function failure(error: unknown): Response {
  const status = error instanceof GitHubError ? error.status : 500;
  const message = (error instanceof Error ? error.message : String(error)).slice(0, 500);
  return Response.json({ error: { code: ERROR_CODES[status] ?? "INTERNAL_ERROR", message } }, { status });
}
