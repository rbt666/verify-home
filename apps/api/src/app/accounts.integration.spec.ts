import type { AddressInfo } from "node:net";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createPrismaClient } from "@verify-home/database";
import { migrateTestDatabase, resetTestDatabase } from "@verify-home/database/testing";

import { createApiServices, type ApiServices } from "./composition.js";
import { readRuntimeConfig } from "./config.js";
import { createApiHttpServer } from "./server.js";

const databaseUrl = process.env.TEST_DATABASE_URL;
const describeWithDatabase = databaseUrl ? describe : describe.skip;

describeWithDatabase("accounts over HTTP", () => {
  let services: ApiServices;
  let server: ReturnType<typeof createApiHttpServer>;
  let base: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl!;
    await migrateTestDatabase(databaseUrl!);
  });

  beforeEach(async () => {
    const prisma = createPrismaClient();
    await resetTestDatabase(prisma);
    await prisma.$disconnect();
    if (server) await stop();
    const config = readRuntimeConfig({ VERIFY_HOME_STORAGE_DIR: "/tmp/verify-home-accounts-spec" });
    services = createApiServices(config);
    server = createApiHttpServer(config, services);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
  });

  afterAll(async () => {
    if (server) await stop();
  });

  async function stop() {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
    await services.prisma.$disconnect();
  }

  const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    fetch(base + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body)
    });
  const setupBody = (overrides = {}) => ({
    code: services.setupService.code,
    email: "Owner_1@Example.com",
    password: "long-enough",
    projectName: "演示项目",
    projectSlug: "demo",
    ...overrides
  });
  const cookieOf = (response: Response) => response.headers.get("set-cookie")!.split(";")[0]!;

  it("requires the setup code, works once, and the issued token can push a checklist", async () => {
    expect(await (await fetch(`${base}/auth/session`)).json()).toMatchObject({
      setupRequired: true,
      user: null
    });
    expect((await post("/auth/setup", setupBody({ code: "guess" }))).status).toBe(403);
    expect((await post("/auth/setup", setupBody({ password: "short" }))).status).toBe(400);

    const created = await post("/auth/setup", setupBody());
    expect(created.status).toBe(201);
    expect(created.headers.get("set-cookie")).toMatch(/HttpOnly; SameSite=Lax/u);
    const { apiToken } = (await created.json()) as { apiToken: string };
    expect((await post("/auth/setup", setupBody())).status).toBe(409);

    const pushed = await post(
      "/projects/demo/checklists",
      {
        slug: "release-1",
        title: "Release",
        requirementKey: "REL-1",
        groups: [
          {
            key: "main",
            title: "Main",
            layout: "card",
            items: [{ key: "open", title: "Open", fields: [{ label: "动作", text: "打开首页" }] }]
          }
        ]
      },
      { Authorization: `Bearer ${apiToken}`, "Idempotency-Key": "k1" }
    );
    expect(pushed.status).toBeLessThan(300);

    const cookie = cookieOf(created);
    expect((await fetch(`${base}/projects/demo/checklists/release-1`)).status).toBe(401);
    expect(
      (await fetch(`${base}/projects/demo/checklists/release-1`, { headers: { cookie } })).status
    ).toBe(200);
  });

  it("lets only one of several concurrent setups win", async () => {
    const statuses = (
      await Promise.all([1, 2, 3].map((n) => post("/auth/setup", setupBody({ email: `u${n}@example.com` }))))
    ).map((response) => response.status);
    expect(statuses.sort()).toEqual([201, 409, 409]);
    expect(await services.prisma.user.count()).toBe(1);
  });

  it("signs in, blocks sibling-origin writes, and signs out on the server", async () => {
    await post("/auth/setup", setupBody());
    expect((await post("/auth/login", { email: "ownerX1@example.com", password: "long-enough" })).status).toBe(401);
    const login = await post("/auth/login", { email: "owner_1@example.com", password: "long-enough" });
    expect(login.status).toBe(204);
    const cookie = cookieOf(login);
    const projects = () => fetch(`${base}/projects`, { headers: { cookie } });
    expect(((await (await projects()).json()) as { data: unknown[] }).data).toHaveLength(1);

    expect((await post("/auth/logout", {}, { cookie, "Sec-Fetch-Site": "same-site" })).status).toBe(403);
    expect((await projects()).status).toBe(200);
    expect((await post("/auth/logout", {}, { cookie, "Sec-Fetch-Site": "same-origin" })).status).toBe(204);
    expect((await projects()).status).toBe(401);
  });

  it("lists checklists and manages projects and tokens for the owner only", async () => {
    const created = await post("/auth/setup", setupBody());
    const cookie = cookieOf(created);
    const { apiToken: firstToken } = (await created.json()) as { apiToken: string };
    const push = (slug: string, project: string, token: string, key = slug) =>
      post(
        `/projects/${project}/checklists`,
        {
          slug,
          title: slug,
          requirementKey: "REL-1",
          groups: [
            {
              key: "main",
              title: "Main",
              items: [{ key: "open", title: "Open", fields: [{ label: "Action", text: "Open it" }] }]
            }
          ]
        },
        { Authorization: `Bearer ${token}`, "Idempotency-Key": `${project}-${key}` }
      );
    const as = (headers: Record<string, string>) => (path: string, method = "GET") =>
      fetch(base + path, { method, headers });
    const owner = as({ cookie });

    // 泄露的 API token 不能用来查看或新建 token。
    for (const path of ["/projects/demo/api-tokens", "/checklists"]) {
      expect((await as({ Authorization: `Bearer ${firstToken}` })(path)).status).toBe(401);
    }

    expect((await post("/projects", { name: "Other", slug: "demo" }, { cookie })).status).toBe(409);
    const other = await post("/projects", { name: "Other", slug: "other" }, { cookie });
    expect(other.status).toBe(201);
    const { apiToken: otherToken } = (await other.json()) as { apiToken: string };
    expect((await push("one", "demo", firstToken)).ok).toBe(true);
    expect((await push("two", "other", otherToken)).ok).toBe(true);
    expect((await push("three", "demo", otherToken)).ok).toBe(false);
    const path = "/projects/demo/checklists/one";
    const detail = async () => (await (await owner(path)).json()) as { roundId: string; submittedAt?: string };
    const submit = (roundId?: string) => post(`${path}/submit`, { roundId }, { cookie });
    const first = await detail();
    expect((await submit(first.roundId)).ok).toBe(true);
    expect((await push("one", "demo", firstToken, "repush")).ok).toBe(true);
    const second = await detail();
    expect(second.roundId).not.toBe(first.roundId);
    expect((await submit()).status).toBe(409);
    expect((await owner(`${path}/submit`, "POST")).status).toBe(409);
    expect((await submit(first.roundId)).status).toBe(409);
    expect((await detail()).submittedAt).toBeUndefined();
    expect((await submit(second.roundId)).ok).toBe(true);

    const { data } = (await (await owner("/checklists")).json()) as {
      data: { slug: string; counts: unknown }[];
    };
    expect(data.map((row) => row.slug)).toEqual(["two", "one"]);
    expect(data[0]!.counts).toEqual({ pending: 1, passed: 0, failed: 0, skipped: 0 });

    const tokens = async (project: string) =>
      ((await (await owner(`/projects/${project}/api-tokens`)).json()) as { data: { id: string }[] }).data;
    const [demoToken] = await tokens("demo");
    expect(JSON.stringify(demoToken)).not.toContain(firstToken);
    expect((await owner(`/projects/other/api-tokens/${demoToken!.id}`, "DELETE")).status).toBe(404);
    expect((await owner(`/projects/demo/api-tokens/${demoToken!.id}`, "DELETE")).status).toBe(204);
    expect(await tokens("demo")).toEqual([]);
    expect((await push("four", "demo", firstToken)).status).toBe(401);

    const replacement = await post("/projects/demo/api-tokens", { name: "Laptop" }, { cookie });
    const { apiToken: newToken } = (await replacement.json()) as { apiToken: string };
    expect((await push("four", "demo", newToken)).ok).toBe(true);

    const stranger = await services.prisma.user.create({
      data: { email: "stranger@example.com", displayName: "Stranger" }
    });
    const session = await services.sessionService.createSession(stranger.id);
    const asStranger = as({ cookie: `verify_home_session=${session.token}` });
    expect((await (await asStranger("/checklists")).json()) as unknown).toEqual({ data: [] });
    expect((await asStranger("/projects/demo/api-tokens")).status).toBe(403);
    expect(
      (await post("/projects", { name: "X", slug: "x" }, { cookie: `verify_home_session=${session.token}` })).status
    ).toBe(403);
  });
});
