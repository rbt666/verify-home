import { describe, expect, it } from "vitest";

import { formatBytes, formatDateTime, formatDurationMs } from "./format";

describe("date and number formatters", () => {
  it("formats date time", () => {
    expect(formatDateTime("2026-07-07T01:02:03.000Z", "en-US")).toContain("2026");
  });

  it("handles invalid dates", () => {
    expect(formatDateTime("not-a-date")).toBe("无效时间");
  });

  it("formats duration", () => {
    expect(formatDurationMs(450)).toBe("450ms");
    expect(formatDurationMs(1200)).toBe("1.2s");
  });

  it("formats bytes", () => {
    expect(formatBytes(1024)).toBe("1.0 KB");
  });
});
