import { describe, expect, it } from "vitest";
import { z } from "zod";

import { createApiClient, createShareApiClient, getApiBaseUrl } from "./client";

describe("api client", () => {
  it("uses the same origin by default without duplicating the api prefix", async () => {
    const previousBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;
    delete process.env.NEXT_PUBLIC_API_BASE_URL;

    let requestedUrl = "";
    const client = createApiClient({
      baseUrl: getApiBaseUrl(),
      fetchImpl: async (input) => {
        requestedUrl = input;
        return new Response(JSON.stringify({ data: [] }), { status: 200 });
      }
    });

    try {
      await client.get("/api/v1/projects");
      expect(requestedUrl).toBe("/api/v1/projects");
    } finally {
      if (previousBaseUrl === undefined) {
        delete process.env.NEXT_PUBLIC_API_BASE_URL;
      } else {
        process.env.NEXT_PUBLIC_API_BASE_URL = previousBaseUrl;
      }
    }
  });

  it("sends request id and session credentials", async () => {
    const calls: RequestInit[] = [];
    const client = createApiClient({
      baseUrl: "https://api.example.test",
      generateRequestId: () => "req_1",
      fetchImpl: async (_input, init) => {
        calls.push(init ?? {});
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "content-type": "application/json" }
        });
      }
    });

    await client.post("/v1/test", { value: 1 });

    expect(calls[0]?.credentials).toBe("include");
    expect(new Headers(calls[0]?.headers).get("X-Request-Id")).toBe("req_1");
    expect(new Headers(calls[0]?.headers).get("Content-Type")).toBe("application/json");
  });

  it("passes FormData through without a Content-Type header", async () => {
    const calls: RequestInit[] = [];
    const client = createApiClient({
      baseUrl: "https://api.example.test",
      generateRequestId: () => "req_upload",
      fetchImpl: async (_input, init) => {
        calls.push(init ?? {});
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
    });

    const form = new FormData();
    form.append("file", new Blob(["png"], { type: "image/png" }), "shot.png");

    await client.post("/v1/uploads", form);

    expect(calls[0]?.body).toBe(form);
    expect(new Headers(calls[0]?.headers).get("Content-Type")).toBeNull();
    expect(new Headers(calls[0]?.headers).get("X-Request-Id")).toBe("req_upload");
  });

  it("drops a caller-provided Content-Type when sending FormData", async () => {
    const calls: RequestInit[] = [];
    const client = createApiClient({
      baseUrl: "https://api.example.test",
      generateRequestId: () => "req_upload_2",
      fetchImpl: async (_input, init) => {
        calls.push(init ?? {});
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
    });

    await client.post("/v1/uploads", new FormData(), {
      headers: { "content-type": "multipart/form-data" }
    });

    expect(new Headers(calls[0]?.headers).get("Content-Type")).toBeNull();
  });

  it("still supports an explicit API base URL", async () => {
    let requestedUrl = "";
    const client = createApiClient({
      baseUrl: "https://api.example.test/",
      fetchImpl: async (input) => {
        requestedUrl = input;
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
    });

    await client.get("/api/v1/test", { query: { page: 2 } });

    expect(requestedUrl).toBe("https://api.example.test/api/v1/test?page=2");
  });

  it("uses share token without cookies", async () => {
    let headers = new Headers();
    let credentials: RequestCredentials | undefined;
    const client = createShareApiClient("https://api.example.test", "share_token", {
      generateRequestId: () => "req_2",
      fetchImpl: async (_input, init) => {
        headers = new Headers(init?.headers);
        credentials = init?.credentials;
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
    });

    await client.get("/v1/shared");

    expect(credentials).toBe("omit");
    expect(headers.get("X-Share-Token")).toBe("share_token");
  });

  it("validates response schema", async () => {
    const client = createApiClient({
      baseUrl: "https://api.example.test",
      generateRequestId: () => "req_3",
      fetchImpl: async () => new Response(JSON.stringify({ count: 2 }), { status: 200 })
    });

    const result = await client.get("/count", {
      schema: z.object({ count: z.number() })
    });

    expect(result.count).toBe(2);
  });
});
