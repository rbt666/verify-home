import { describe, expect, it } from "vitest";

import { buildInstallCommand } from "./api";

describe("buildInstallCommand", () => {
  it("stores the token in a private file and never passes it as an argument", () => {
    const command = buildInstallCommand({
      project: { slug: "demo", name: "演示" },
      apiToken: "vhat_secret",
      apiBaseUrl: "https://verify.example.com",
      webBaseUrl: "https://verify.example.com"
    });

    expect(command).toContain("umask 077");
    expect(command).toContain("~/.config/verify-home/demo.env");
    expect(command.split("\n").filter((line) => line.includes("vhat_secret"))).toEqual([
      "VERIFY_HOME_API_TOKEN=vhat_secret"
    ]);
    expect(command.split("\n").at(-1)).toBe(
      "curl -fsSL 'https://verify.example.com/agent/install.sh' | sh -s -- 'https://verify.example.com' demo"
    );
  });
});
