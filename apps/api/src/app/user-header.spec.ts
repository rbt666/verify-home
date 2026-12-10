import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it } from "vitest";

import { readRuntimeConfig } from "./config.js";
import { createApiHttpServer } from "./server.js";

const USER_ID = "00000000-0000-4000-8000-000000000001";

describe("X-User-Id trust", () => {
  const servers: ReturnType<typeof createApiHttpServer>[] = [];

  afterEach(async () => {
    await Promise.all(
      servers.splice(0).map(
        (server) => new Promise<void>((resolve) => server.close(() => resolve()))
      )
    );
  });

  async function requestProjects(env: NodeJS.ProcessEnv) {
    const seenUserIds: string[] = [];
    const services = {
      prisma: {
        projectMember: {
          async findMany({ where }: { where: { userId: string } }) {
            seenUserIds.push(where.userId);
            return [];
          }
        },
        project: {
          async findMany() {
            return [];
          }
        }
      }
    };
    const server = createApiHttpServer(readRuntimeConfig(env), services as never);
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    const response = await fetch(`http://127.0.0.1:${port}/api/v1/projects`, {
      headers: { "X-User-Id": USER_ID }
    });
    return { status: response.status, seenUserIds };
  }

  it("ignores a client-supplied header by default", async () => {
    expect(await requestProjects({})).toEqual({ status: 401, seenUserIds: [] });
  });

  it("accepts the header only when the proxy is explicitly trusted", async () => {
    const result = await requestProjects({ VERIFY_HOME_TRUST_USER_HEADER: "1" });
    expect(result.status).toBe(200);
    expect(result.seenUserIds).toEqual([USER_ID]);
  });
});
