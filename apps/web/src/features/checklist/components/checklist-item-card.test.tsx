import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "../../../lib/api-client/errors";
import { ChecklistItemCard } from "./checklist-item-card";
import type { ChecklistItem, ChecklistResult } from "../types";

afterEach(() => {
  vi.useRealTimers();
});

describe("ChecklistItemCard", () => {
  it("uploads a pasted image to its checklist item while the gallery is collapsed", async () => {
    const onUpload = vi.fn();
    renderCard({ onUpload });
    const image = new File(["image"], "clipboard.png", { type: "image/png" });
    const target = screen.getByRole("textbox", { name: "支付只扣一次 粘贴图片" });
    await act(async () => {
      fireEvent.paste(target, { clipboardData: { files: [image] } });
    });
    expect(onUpload).toHaveBeenCalledWith(item.id, image);
  });

  it("debounces note saves for 800ms and sends the current version", async () => {
    vi.useFakeTimers();
    const onSave = vi.fn(async (_itemId, input): Promise<ChecklistResult> => ({
      ...item.result,
      note: input.note ?? undefined,
      version: 4
    })) as never;
    renderCard({ onSave });

    fireEvent.change(screen.getByRole("textbox", { name: "支付只扣一次 记录" }), {
      target: { value: "订单重复" }
    });
    await act(async () => vi.advanceTimersByTime(799));
    expect(onSave).not.toHaveBeenCalled();

    await act(async () => vi.advanceTimersByTime(1));
    expect(onSave).toHaveBeenCalledWith("item-1", { version: 3, note: "订单重复" });
  });

  it("retries a failed status along with subsequent notes", async () => {
    vi.useFakeTimers();
    const onSave = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(item.result);
    renderCard({ onSave });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "未通过" })); });
    fireEvent.change(screen.getByLabelText("支付只扣一次 记录"), { target: { value: "说明" } });
    await act(async () => vi.advanceTimersByTime(800));
    expect(onSave).toHaveBeenLastCalledWith(item.id, { status: "failed", note: "说明", version: 3 });
  });

  it("reloads the server value and warns after a 409 conflict", async () => {
    vi.useFakeTimers();
    const onConflict = vi.fn(async () => undefined);
    const onSave = vi.fn(async () => {
      throw new ApiError({ code: "CONFLICT", message: "stale", status: 409 });
    });
    renderCard({ onSave, onConflict });

    fireEvent.change(screen.getByRole("textbox", { name: "支付只扣一次 记录" }), {
      target: { value: "旧内容" }
    });
    await act(async () => vi.advanceTimersByTime(800));

    expect(onConflict).toHaveBeenCalledTimes(1);
    expect(screen.getByText("内容已由他人更新，已刷新为服务器版本")).toBeInTheDocument();
  });
});

const item: ChecklistItem = {
  id: "item-1",
  key: "payment",
  title: "支付只扣一次",
  fields: [{ label: "动作", text: "提交支付" }],
  needsScreenshot: false,
  result: {
    status: "pending",
    staleNote: false,
    version: 3,
    updatedAt: "2026-08-13T08:00:00.000Z"
  },
  screenshots: []
};

function renderCard(overrides: {
  onSave?: (
    itemId: string,
    input: import("../types").UpdateChecklistResultInput
  ) => Promise<ChecklistResult>;
  onUpload?: import("./checklist-item-card").ChecklistItemCardProps["onUpload"];
  onConflict?: () => Promise<unknown>;
} = {}) {
  return render(
    <ChecklistItemCard
      item={item}
      onSave={overrides.onSave ?? (async () => item.result)}
      onConflict={overrides.onConflict ?? (async () => undefined)}
      onUpload={overrides.onUpload ?? (async () => {
        throw new Error("not used");
      })}
      onDeleteScreenshot={async () => undefined}
    />
  );
}
