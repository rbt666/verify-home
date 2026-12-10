import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { createApiClient } from "../../../lib/api-client/client";
import { ShareLinkDialog } from "./share-link-dialog";

describe("ShareLinkDialog", () => {
  it("creates and displays a share link", async () => {
    const client = createApiClient({
      baseUrl: "https://api.example.test",
      generateRequestId: () => "req_share",
      fetchImpl: async () =>
        new Response(JSON.stringify({ url: "https://verify.example.test/share/vh_share_token" }), {
          status: 200
        })
    });

    render(<ShareLinkDialog runId="run-1" client={client} onClose={() => undefined} />);
    fireEvent.click(screen.getByRole("button", { name: "创建链接" }));

    await waitFor(() => {
      expect(screen.getByText("https://verify.example.test/share/vh_share_token")).toBeInTheDocument();
    });
  });

  it("calls onClose", () => {
    const onClose = vi.fn();

    render(<ShareLinkDialog runId="run-1" onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "关闭" }));

    expect(onClose).toHaveBeenCalled();
  });
});
