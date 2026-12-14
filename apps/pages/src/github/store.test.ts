import { beforeEach, expect, it } from "vitest";

import { checklistDetailSchema, type ChecklistDetail } from "../../../web/src/features/checklist/types";
import { GitHubRepository } from "./repository";
import { GitHubChecklistStore } from "./store";

const FOLDER = "checklists/release";
let files: Map<string, { text: string; sha: string }>;
let drafts: Map<string, string>;
let commits: number;
let dropResponse = false;
let beforeWrite: ((path: string) => void) | undefined;

function put(path: string, value: unknown): void {
  files.set(path, { text: typeof value === "string" ? value : JSON.stringify(value), sha: `sha-${++commits}` });
}

const checklist = (loginText = "Sign in") => ({
  slug: "release",
  title: "Release",
  requirementKey: "R-1",
  groups: [
    {
      key: "main",
      title: "Main",
      risk: "crit",
      items: [
        { key: "login", title: "Login works", fields: [{ label: "Action", text: loginText }] },
        { key: "logout", title: "Logout works", fields: [{ label: "Action", text: "Sign out" }] }
      ]
    }
  ]
});

/** What the agent's script does: one commit with the checklist and a feedback file without results. */
function push(content: unknown): void {
  put(`${FOLDER}/checklist.json`, content);
  put(`${FOLDER}/feedback.json`, { slug: "release", roundId: `round-${commits}`, submittedAt: null });
}

async function github(url: string, init?: RequestInit): Promise<Response> {
  if (url === "https://api.github.com/graphql") {
    const { input } = JSON.parse(String(init?.body)).variables;
    if (!input) return Response.json({ data: { repository: { defaultBranchRef: { name: "main", target: { oid: String(commits) } } } } });
    const filesToCommit = input.fileChanges.additions as { path: string; contents: string }[];
    for (const file of filesToCommit) beforeWrite?.(file.path);
    if (input.expectedHeadOid !== String(commits)) return Response.json({ errors: [{ type: "STALE_DATA", message: "changed" }] });
    for (const file of filesToCommit) put(file.path, Buffer.from(file.contents, "base64").toString());
    if (dropResponse) throw new Error("connection lost");
    return Response.json({ data: { createCommitOnBranch: { commit: { oid: String(commits) } } } });
  }
  const path = decodeURIComponent(new URL(url).pathname.split("/contents/")[1]!);
  const method = init?.method ?? "GET";
  if (method !== "GET") beforeWrite?.(path);
  const file = files.get(path);
  if (method === "GET") {
    if (file === undefined) return Response.json({ message: "Not Found" }, { status: 404 });
    if (new Headers(init?.headers).get("accept")?.includes("raw")) return new Response(file.text);
    return Response.json({ sha: file.sha, content: Buffer.from(file.text).toString("base64") });
  }
  const body = JSON.parse(String(init?.body)) as { content: string; sha?: string };
  if (body.sha !== file?.sha) return Response.json({ message: "does not match" }, { status: 409 });
  if (method === "DELETE") {
    files.delete(path);
    return Response.json({});
  }
  put(path, Buffer.from(body.content, "base64").toString());
  return Response.json({ content: { sha: files.get(path)!.sha } });
}

/** Opens the checklist as a new page would, in the browser that owns `storage`. */
function open(storage = drafts) {
  const store = new GitHubChecklistStore(new GitHubRepository("me/data", "token", github), "release", {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => void storage.set(key, value),
    removeItem: (key) => void storage.delete(key)
  });
  const call = async (method: string, path: string, body?: BodyInit) => {
    const response = await store.fetch(`https://x.invalid/api/v1${path}`, { method, ...(body !== undefined ? { body } : {}) });
    return { status: response.status, body: response.status === 204 ? undefined : await response.json() };
  };
  return {
    load: async (): Promise<ChecklistDetail> => checklistDetailSchema.parse((await call("GET", "/projects/me/checklists/release")).body),
    loadError: async () => (await call("GET", "/projects/me/checklists/release")).body.error.message as string,
    review: (key: string, patch: object) => call("PATCH", `/checklist-items/${key}/result`, JSON.stringify(patch)),
    upload: (key: string, file: File) => {
      const form = new FormData();
      form.append("file", file);
      return call("POST", `/checklist-items/${key}/screenshots`, form);
    },
    removeScreenshot: (id: string) => call("DELETE", `/checklist-screenshots/${encodeURIComponent(id)}`),
    handBack: () => call("POST", "/projects/me/checklists/release/submit")
  };
}

const feedback = () => JSON.parse(files.get(`${FOLDER}/feedback.json`)!.text);
const item = (detail: ChecklistDetail, index: number) => detail.groups[0]!.items[index]!;

beforeEach(() => {
  files = new Map();
  drafts = new Map();
  commits = 0;
  dropResponse = false;
  beforeWrite = undefined;
  push(checklist());
});

it("keeps results in the browser until they are handed back", async () => {
  const page = open();
  expect((await page.load()).submittedAt).toBeUndefined();
  await page.review("login", { version: 0, status: "failed", note: "按钮没反应" });
  await page.review("logout", { version: 0, status: "passed" });

  expect(files.has(`${FOLDER}/results.json`)).toBe(false);
  expect(item(await open().load(), 0).result).toMatchObject({ status: "failed", note: "按钮没反应" });

  const { body } = await page.handBack();
  expect(feedback()).toMatchObject({
    slug: "release",
    title: "Release",
    submittedAt: body.submittedAt,
    counts: { pending: 0, passed: 1, failed: 1, skipped: 0 },
    items: [{ key: "login", risk: "crit", status: "failed", note: "按钮没反应", staleNote: false, screenshots: [] }]
  });
  // Any other browser sees the same.
  const elsewhere = await open(new Map()).load();
  expect(elsewhere.submittedAt).toBe(body.submittedAt);
  expect(item(elsewhere, 1).result.status).toBe("passed");
});

it("resets only changed items in the next round", async () => {
  const page = open();
  await page.load();
  await page.review("login", { version: 0, status: "failed", note: "broken" });
  await page.review("logout", { version: 0, status: "passed" });
  await page.handBack();

  push(checklist("Fixed. Sign in again"));

  const next = await open().load();
  expect(next.submittedAt).toBeUndefined();
  expect(item(next, 0).result).toMatchObject({ status: "pending", note: "broken", staleNote: true });
  expect(item(next, 1).result.status).toBe("passed");
});

it("does not hand back results for a checklist the agent just replaced", async () => {
  const page = open();
  await page.load();
  await page.review("login", { version: 0, status: "passed" });
  push(checklist("New text"));
  expect((await page.handBack()).status).toBe(409);
  expect(feedback().submittedAt).toBeNull();

  // The same when the push lands between the check and the final write.
  await page.load();
  beforeWrite = (path) => {
    if (path.endsWith("feedback.json")) {
      beforeWrite = undefined;
      push(checklist("Even newer"));
    }
  };
  expect((await page.handBack()).status).toBe(409);
  expect(feedback().submittedAt).toBeNull();
  expect((await page.load()).submittedAt).toBeUndefined();
});

it("keeps a change made while handing back", async () => {
  const page = open();
  await page.load();
  await page.review("login", { version: 0, status: "passed" });
  let change: Promise<unknown> | undefined;
  beforeWrite = (path) => {
    if (path.endsWith("results.json")) change = page.review("login", { version: 1, status: "failed" });
  };
  expect((await page.handBack()).status).toBe(409);
  await change;
  const detail = await page.load();
  expect(detail.submittedAt).toBeUndefined();
  expect(item(detail, 0).result.status).toBe("failed");
});

it("rejects a result based on an outdated version", async () => {
  const page = open();
  await page.load();
  await page.review("login", { version: 0, status: "passed" });
  expect((await page.review("login", { version: 0, status: "failed" })).status).toBe(409);
});

it("stores screenshots in the repository and tells the agent where they are", async () => {
  const page = open();
  await page.load();
  const image = new File(["pixels"], "a.png", { type: "image/png" });
  const { body: first } = await page.upload("login", image);
  const { body: second } = await page.upload("login", image);
  expect(files.has(first.id)).toBe(true);
  expect((await page.removeScreenshot(first.id)).status).toBe(204);
  expect(files.has(first.id)).toBe(false);
  expect((await page.upload("login", new File(["x"], "a.svg", { type: "image/svg+xml" }))).status).toBe(422);

  await page.handBack();
  expect(feedback().items[0].screenshots).toEqual([{ path: second.id, contentType: "image/png" }]);
  expect(item(await open(new Map()).load(), 0).screenshots).toHaveLength(1);
});

it("shows a checklist with harmless mistakes and explains the others", async () => {
  const sloppy = checklist() as ReturnType<typeof checklist> & { extra?: string };
  sloppy.extra = "ignored";
  sloppy.groups[0]!.risk = "critical";
  push(sloppy);
  expect((await open().load()).groups).toHaveLength(1);

  push({ title: "x", groups: [{ key: "a", items: [] }] });
  expect(await open().loadError()).toMatch(/groups\.0\.title: Required/u);
  push({ ...checklist(), groups: [...checklist().groups, ...checklist().groups] });
  expect(await open().loadError()).toMatch(/item key "login" is used twice/u);
});

it("never publishes half a handoff, preserves the draft and allows retry", async () => {
  const page = open();
  await page.load();
  await page.review("login", { version: 0, status: "failed", note: "按钮" });
  beforeWrite = (path) => { if (path.endsWith("feedback.json")) throw new Error("offline"); };
  expect((await page.handBack()).status).toBe(500);
  expect(files.has(`${FOLDER}/results.json`)).toBe(false);
  expect(feedback().submittedAt).toBeNull();
  expect((await open(new Map()).load()).submittedAt).toBeUndefined();
  beforeWrite = undefined;
  const retry = open();
  expect(item(await retry.load(), 0).result.note).toBe("按钮");
  expect((await retry.handBack()).status).toBe(200);
  expect(feedback().items[0].note).toBe("按钮");
});

it("rejects an old browser, including after reload, without destroying either review", async () => {
  const device = new Map<string, string>();
  const a = open(), b = open(device);
  await Promise.all([a.load(), b.load()]);
  await a.review("login", { version: 0, status: "failed", note: "broken" });
  await b.review("logout", { version: 0, status: "passed", note: "local" });
  expect((await a.handBack()).status).toBe(200);
  expect((await b.handBack()).status).toBe(409);
  expect(await open(device).loadError()).toBeTruthy();
  expect([...device.values()][0]).toContain("local");
  expect(feedback().items[0].note).toBe("broken");
  expect((await open(new Map()).load()).submittedAt).toBeTruthy();
});

it("rechecks the baseline after unrelated commits and supports handing back again", async () => {
  const page = open();
  await page.load();
  beforeWrite = () => { beforeWrite = undefined; put("other.json", {}); };
  expect((await page.handBack()).status).toBe(200);
  await page.review("login", { version: 0, status: "failed" });
  expect((await page.handBack()).status).toBe(200);
  expect(feedback().counts.failed).toBe(1);
});

it("recognizes an accepted commit even when its response was lost", async () => {
  const page = open();
  await page.load();
  await page.review("login", { version: 0, status: "failed" });
  dropResponse = true;
  expect((await page.handBack()).status).toBe(200);
  expect(drafts.size).toBe(0);
  expect(feedback().counts.failed).toBe(1);
});

it("stops after one unrelated retry and keeps the local draft", async () => {
  const page = open();
  await page.load();
  await page.review("login", { version: 0, status: "failed" });
  let tries = 0;
  beforeWrite = path => { if (path.endsWith("results.json")) put("other", ++tries); };
  expect((await page.handBack()).status).toBe(409);
  expect(tries).toBe(2);
  expect(item(await open().load(), 0).result.status).toBe("failed");
});

it("keeps item results but requires a fresh handoff even for identical pushes", async () => {
  const a = open();
  await a.load();
  await a.review("login", { version: 0, status: "passed" });
  await a.handBack();
  const first = feedback().roundId;
  push(checklist());
  const next = feedback().roundId;
  expect(next).not.toBe(first);
  expect((await a.handBack()).status).toBe(409);
  const b = open();
  const detail = await b.load();
  expect(detail.submittedAt).toBeUndefined();
  expect(item(detail, 0).result.status).toBe("passed");
  push(checklist());
  expect((await b.handBack()).status).toBe(409);
  const third = feedback().roundId;
  await b.load();
  expect((await b.handBack()).status).toBe(200);
  expect(feedback().roundId).toBe(third);
  expect((await open().load()).submittedAt).toBeTruthy();
});

it("supports old push markers without a round id", async () => {
  put(`${FOLDER}/feedback.json`, { slug: "release", submittedAt: null });
  const page = open();
  await page.load();
  expect((await page.handBack()).status).toBe(200);
  expect(feedback().roundId).toBeTruthy();
  expect((await open().load()).submittedAt).toBeTruthy();
});

it("does not infer delivery from equal timestamps across rounds", async () => {
  const page = open();
  await page.load();
  await page.handBack();
  put(`${FOLDER}/feedback.json`, { ...feedback(), roundId: "different" });
  expect((await open().load()).submittedAt).toBeUndefined();
});

it("includes screenshot-only passes and omits plain passes", async () => {
  const page = open();
  await page.load();
  for (const key of ["login", "logout"]) await page.review(key, { version: 0, status: "passed" });
  const { body } = await page.upload("login", new File(["pixels"], "a.png", { type: "image/png" }));
  await page.handBack();
  expect(feedback()).toMatchObject({
    counts: { passed: 2 },
    items: [{ key: "login", screenshots: [{ path: body.id }] }]
  });
});
