import { expect, it } from "vitest";

import { parseRoute } from "./route";

it.each([
  ["", undefined],
  ["#/", undefined],
  ["#/connect", {}],
  ["#/me/data", { repository: "me/data" }],
  ["#/me/data/checkout-retry", { repository: "me/data", checklist: "checkout-retry" }],
  ["#/me/data/preview", { repository: "me/data", checklist: "preview" }],
  ["#/me/data/preview/12ab", { repository: "me/data", preview: "12ab" }],
  ["#/me/..%2F", undefined]
])("%s", (hash, expected) => {
  expect(parseRoute(hash)).toEqual(expected);
});
