import { expect, it } from "vitest";

import { checklistDetailSchema } from "../../../web/src/features/checklist/types";
import { BUG_KEY } from "./content";
import { DemoStore } from "./store";

const url = (path: string) => `https://demo.invalid/api/v1${path}`;
const review = (store: DemoStore, key: string, body: object) =>
  store.fetch(url(`/checklist-items/${key}/result`), { method: "PATCH", body: JSON.stringify(body) });

it.each(["zh", "en"] as const)("answers in the format the checklist interface expects (%s)", (locale) => {
  const store = new DemoStore();
  store.locale = locale;
  expect(() => checklistDetailSchema.parse(store.detail())).not.toThrow();
});

it("reopens only failed items in the next round", async () => {
  const store = new DemoStore();
  await review(store, "coupon", { version: 0, status: "passed" });
  await review(store, BUG_KEY, { version: 0, status: "failed", note: "two orders" });
  await store.fetch(url("/projects/demo/checklists/checkout/submit"), { method: "POST" });

  expect(store.feedback()).toMatchObject({
    counts: { pending: 1, passed: 1, failed: 1, skipped: 0 },
    items: [{ key: BUG_KEY, status: "failed", note: "two orders" }, { key: "message", status: "pending" }]
  });

  store.startNextRound();

  expect(store.submitted).toBe(false);
  expect(store.statusOf("coupon")).toBe("passed");
  expect(store.detail().groups[0]!.items[0]).toMatchObject({
    key: BUG_KEY,
    result: { status: "pending", note: "two orders", staleNote: true }
  });
  expect(() => checklistDetailSchema.parse(store.detail())).not.toThrow();
});

it("takes the hand-back away when a result changes afterwards", async () => {
  const store = new DemoStore();
  await store.fetch(url("/projects/demo/checklists/checkout/submit"), { method: "POST" });
  await review(store, "coupon", { version: 0, status: "failed" });
  expect(store.submitted).toBe(false);
});

it("keeps screenshot evidence in the demo feedback even when the item passed", async () => {
  const store = new DemoStore();
  await review(store, "coupon", { version: 0, status: "passed" });
  await review(store, "message", { version: 0, status: "passed" });
  const body = new FormData();
  body.set("file", new File(["pixels"], "a.png", { type: "image/png" }));
  await store.fetch(url("/checklist-items/coupon/screenshots"), { method: "POST", body });
  expect(store.feedback().items).toMatchObject([{ key: BUG_KEY }, { key: "coupon", screenshots: 1 }]);
});
