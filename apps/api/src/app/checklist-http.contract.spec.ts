import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it } from "vitest";

import { ApiTokenScope } from "@verify-home/shared";

import { ApiTokenScopeMissingError } from "../modules/auth/domain/errors.js";
import type { ApiRuntimeConfig } from "./config.js";
import { createApiHttpServer } from "./server.js";

describe("checklist HTTP contract", () => {
  const servers: ReturnType<typeof createApiHttpServer>[] = [];

  afterEach(async () => {
    await Promise.all(
      servers.splice(0).map(
        (server) => new Promise<void>((resolve) => server.close(() => resolve()))
      )
    );
  });

  it("requires checklist:write and returns 403 for a token without it", async () => {
    const requiredScopes: string[][] = [];
    const services = {
      authService: {
        async verifyApiToken(_token: string, options: { requiredScopes: string[] }) {
          requiredScopes.push([...options.requiredScopes]);
          throw new ApiTokenScopeMissingError(options.requiredScopes);
        }
      }
    };
    const server = createApiHttpServer(config, services as never);
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;

    const response = await fetch(
      `http://127.0.0.1:${port}/api/v1/projects/verify-home/checklists`,
      {
        method: "POST",
        headers: {
          Authorization: "Bearer read-only-token",
          "Content-Type": "application/json"
        },
        body: "{}"
      }
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: {
        code: "FORBIDDEN",
        message: "API token is missing required scope: checklist:write."
      }
    });
    expect(requiredScopes).toEqual([[ApiTokenScope.ChecklistWrite]]);
  });
});

const config: ApiRuntimeConfig = {
  port: 0,
  host: "127.0.0.1",
  publicApiBaseUrl: "http://127.0.0.1",
  publicWebBaseUrl: "http://127.0.0.1",
  corsOrigin: "*",
  allowAnonymousRead: false,
  trustUserHeader: false,
  storage: {
    driver: "local",
    bucket: "test",
    localDir: "/tmp/verify-home-http-contract",
    signedUrlExpiresInSeconds: 60
  }
};
