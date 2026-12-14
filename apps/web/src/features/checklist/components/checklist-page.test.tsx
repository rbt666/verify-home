import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";

import { createApiClient } from "../../../lib/api-client/client";
import { ChecklistPage } from "./checklist-page";

it("saves a note that was just typed before handing back", async () => {
  const now = "2026-01-01T00:00:00.000Z";
  const roundId = "0e549647-011f-4250-b34a-5bfd59e9751a";
  const calls: string[] = [];
  const client = createApiClient({
    baseUrl: "https://api.example.test",
    fetchImpl: async (_url, init) => {
      if (init?.method === "PATCH") {
        const { note } = JSON.parse(String(init.body)) as { note: string };
        calls.push(`note: ${note}`);
        return Response.json({ status: "pending", note, staleNote: false, version: 1, updatedAt: now });
      }
      if (init?.method === "POST") {
        expect(JSON.parse(String(init.body))).toEqual({ roundId });
        calls.push("submit");
        return Response.json({ submittedAt: now });
      }
      return Response.json({
        id: "c", roundId, slug: "release", title: "发布", status: "active", updatedAt: now,
        groups: [{
          id: "g", key: "g", title: "组", layout: "card",
          items: [{
            id: "i", key: "i", title: "登录", fields: [], needsScreenshot: false, screenshots: [],
            result: { status: "pending", staleNote: false, version: 0, updatedAt: now }
          }]
        }]
      });
    }
  });
  render(<ChecklistPage projectSlug="demo" slug="release" client={client} />);

  fireEvent.change(await screen.findByLabelText("登录 记录"), { target: { value: "按钮没反应" } });
  fireEvent.click(screen.getByRole("button", { name: "交给 agent" }));

  await waitFor(() => expect(calls).toEqual(["note: 按钮没反应", "submit"]));
  expect(await screen.findByText(/Feedback 地址/u)).toBeInTheDocument();
});

it.each(["note", "status", "upload", "delete"])("blocks handoff on a pending or failed %s", async (kind) => {
  const now = "2026-01-01T00:00:00.000Z";
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let pending = false;
  let online = false;
  let submitted = false;
  const client = createApiClient({
    baseUrl: "https://api.example.test",
    fetchImpl: async (url, init) => {
      if (url.endsWith("/submit")) {
        submitted = true;
        return Response.json({ submittedAt: now });
      }
      if (init?.method && init.method !== "GET") {
        pending = true;
        await gate;
        if (!online) throw new Error("offline");
        if (kind === "delete") return new Response(null, { status: 204 });
        if (kind === "upload") return Response.json({ id: "s2", url: "https://example.com/b", originalUrl: "https://example.com/b", expiresAt: now, contentType: "image/png" });
        return Response.json({ status: "failed", staleNote: false, version: 1, updatedAt: now });
      }
      return Response.json({
        id: "c", slug: "release", title: "发布", status: "active", updatedAt: now,
        groups: [{
          id: "g", key: "g", title: "组", layout: "card",
          items: [{
            id: "i", key: "i", title: "登录", fields: [], needsScreenshot: false,
            screenshots: [{ id: "s", url: "https://example.com/a", originalUrl: "https://example.com/a", expiresAt: now, contentType: "image/png" }],
            result: { status: "pending", staleNote: false, version: 0, updatedAt: now }
          }]
        }]
      });
    }
  });
  const { container } = render(<ChecklistPage projectSlug="demo" slug="release" client={client} />);
  const note = await screen.findByLabelText("登录 记录");
  if (kind === "note") fireEvent.change(note, { target: { value: "按钮没反应" } });
  if (kind === "status") fireEvent.click(screen.getByRole("button", { name: "未通过" }));
  if (kind === "delete") fireEvent.click(screen.getByRole("button", { name: "删除" }));
  if (kind === "upload") fireEvent.change(container.querySelector('input[type="file"]')!, {
    target: { files: [new File(["pixels"], "a.png", { type: "image/png" })] }
  });
  await waitFor(() => expect(pending).toBe(true), { timeout: 2000 });
  fireEvent.click(screen.getByRole("button", { name: "交给 agent" }));
  expect(note).toBeDisabled();
  expect(submitted).toBe(false);
  release();
  expect(await screen.findByText(/未交接。请检查/)).toBeInTheDocument();
  expect(note).toBeEnabled();
  expect(submitted).toBe(false);
  if (kind === "upload") expect(screen.getByRole("button", { name: "删除" })).toBeDisabled();
  online = true;
  fireEvent.click(screen.getByRole("button", { name: kind === "upload" || kind === "delete" ? "重试" : "保存失败，重新保存" }));
  fireEvent.click(screen.getByRole("button", { name: "交给 agent" }));
  expect(await screen.findByText(/Feedback 地址/u)).toBeInTheDocument();
  expect(submitted).toBe(true);
});
