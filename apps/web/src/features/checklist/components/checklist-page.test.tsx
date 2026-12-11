import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";

import { createApiClient } from "../../../lib/api-client/client";
import { ChecklistPage } from "./checklist-page";

it("saves a note that was just typed before handing back", async () => {
  const now = "2026-01-01T00:00:00.000Z";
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
        calls.push("submit");
        return Response.json({ submittedAt: now });
      }
      return Response.json({
        id: "c", slug: "release", title: "发布", status: "active", updatedAt: now,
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
