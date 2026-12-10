import { describe, expect, it } from "vitest";

import { safeNextPath } from "./api";

describe("safeNextPath", () => {
  const origin = "https://verify.example.com";

  it("keeps local paths", () => {
    expect(safeNextPath("/projects?project=demo#top", origin)).toBe("/projects?project=demo#top");
  });

  it.each([null, "", "https://evil.example", "//evil.example/x", "/.//evil.example", "/\\evil.example", "javascript:alert(1)"])(
    "falls back to home for %s",
    (next) => expect(safeNextPath(next, origin)).toBe("/")
  );
});
