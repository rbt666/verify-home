import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, test } from "@playwright/test";

// Needs a fresh, running deployment: VERIFY_SETUP_URL is the link printed in its startup log.
test("first run: set up, install the skill, push a checklist, review it, read the feedback", async ({ page }) => {
  const setupUrl = process.env.VERIFY_SETUP_URL;
  test.skip(!setupUrl, "set VERIFY_SETUP_URL to run against a fresh deployment");
  const origin = new URL(setupUrl!).origin;
  const home = mkdtempSync(join(tmpdir(), "verify-home-agent-"));
  mkdirSync(join(home, ".claude"));
  // Desktop sessions may point XDG_CONFIG_HOME elsewhere; the skill must not care.
  const env = { PATH: process.env.PATH!, HOME: home, XDG_CONFIG_HOME: join(home, "elsewhere") };
  const sh = (...args: string[]) => execFileSync("sh", args, { env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const cli = (...args: string[]) =>
    sh(join(home, ".claude/skills/verify-home/scripts/verify-home.sh"), ...args);

  try {
    await page.goto(`${origin}/`);
    await expect(page).toHaveURL(`${origin}/setup`);
    await page.goto(setupUrl!);

    // The browser asks for Chinese; switching keeps what was typed and survives a reload.
    await page.getByLabel("管理员邮箱").fill("kept@example.com");
    await page.getByRole("button", { name: "English" }).click();
    await expect(page.getByRole("heading", { name: "First-time setup" })).toBeVisible();
    await expect(page.getByLabel("Admin email")).toHaveValue("kept@example.com");
    await page.reload();
    await expect(page.getByRole("heading", { name: "First-time setup" })).toBeVisible();
    await page.getByRole("button", { name: "中文" }).click();

    await page.getByLabel("管理员邮箱").fill("owner@example.com");
    await page.getByLabel(/^密码/).fill("correct-horse");
    await page.getByLabel("项目名称").fill("商城");
    await page.getByLabel(/^项目标识/).fill("shop");
    await page.getByRole("button", { name: "创建" }).click();

    // Paste the command exactly as a user would, into a clean home directory.
    const installed = sh("-c", await page.getByLabel("Agent 安装命令").inputValue());
    expect(installed).toContain("OK: project 'shop'");
    expect(statSync(join(home, ".config/verify-home/shop.env")).mode & 0o077).toBe(0);
    expect(readFileSync(join(home, ".agents/skills/verify-home/SKILL.md"), "utf8")).toContain("name: verify-home");

    await page.getByRole("link", { name: "我已保存，进入工作台" }).click();
    await expect(page.getByText("还没有验收单")).toBeVisible();

    const { checklistUrl } = JSON.parse(cli("push", resolve("examples/checklist.zh-CN.json")));
    expect(JSON.parse(cli("push", resolve("examples/checklist.en.json"))).created).toBe(true);
    expect(JSON.parse(cli("push", resolve("examples/checklist.zh-CN.json"))).created).toBe(false);

    // Signed out, the link leads through the login page and back.
    await page.context().clearCookies();
    await page.goto(checklistUrl);
    await page.getByRole("link", { name: "去登录" }).click();
    await page.getByLabel("邮箱").fill("owner@example.com");
    await page.getByLabel("密码").fill("wrong-password");
    await page.getByRole("button", { name: "登录" }).click();
    await expect(page.getByText("邮箱或密码不正确。")).toBeVisible();
    await page.getByLabel("密码").fill("correct-horse");
    await page.getByRole("button", { name: "登录" }).click();
    await expect(page).toHaveURL(checklistUrl);

    await page.goto(`${origin}/`);
    await page.getByRole("region", { name: "待验收" }).getByRole("link", { name: /支付重试/ }).click();
    const passed = page.getByRole("button", { name: "通过", exact: true });
    await passed.nth(0).click();
    await expect(passed.nth(0)).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "未通过", exact: true }).nth(1).click();
    const note = page.getByLabel("键盘弹出时仍能看到“支付”按钮 记录");
    await note.fill("iPhone 上按钮被挡住了");
    await note.blur();
    await expect.poll(() => JSON.parse(cli("feedback", "checkout-retry"))
      .items.find((item: { key: string }) => item.key === "keyboard")?.note).toBe("iPhone 上按钮被挡住了");
    expect(JSON.parse(cli("feedback", "checkout-retry")).submittedAt).toBeNull();
    await page.getByRole("button", { name: /交给 agent/i }).click();
    await expect.poll(() => {
      const { counts, submittedAt } = JSON.parse(cli("feedback", "checkout-retry"));
      return { ...counts, submitted: submittedAt !== null };
    }).toEqual({ pending: 0, passed: 1, failed: 1, skipped: 0, submitted: true });

    await page.goto(`${origin}/`);
    await expect(page.getByRole("region", { name: "已交回" })).toContainText("1 项未通过");

    // Publish a page whose title needs escaping, then add a version.
    const html = join(home, 'de"mo;1.html');
    execFileSync("sh", ["-c", 'printf "<h1>Hello</h1>" > "$0"', html]);
    const preview = JSON.parse(cli("preview", html, 'A "quoted" \\ title; ok'));
    await page.goto(preview.previewUrl);
    await expect(page).toHaveTitle(/A "quoted" \\ title; ok/);
    await expect(page.frameLocator("iframe").locator("h1")).toHaveText("Hello");
    expect(JSON.parse(cli("preview", html, "Again", preview.id)).version).toBe(2);

    // A second project gets its own credentials, and the script asks which one to use.
    await page.goto(`${origin}/agent-access`);
    await page.getByLabel("新项目名称").fill("博客");
    await page.getByLabel("新项目标识").fill("blog");
    await page.getByRole("button", { name: "创建" }).click();
    expect(sh("-c", await page.getByLabel("Agent 安装命令").inputValue())).toContain("OK: project 'blog'");
    expect(() => cli("feedback", "checkout-retry")).toThrow(/choose one with --project: blog shop/);
    expect(JSON.parse(cli("--project", "shop", "feedback", "checkout-retry")).counts.failed).toBe(1);

    // Revoking a token cuts the agent off at once; a new one restores access.
    await page.goto(`${origin}/agent-access`);
    const shop = page.getByRole("region", { name: "商城" });
    page.once("dialog", (dialog) => void dialog.accept());
    await shop.getByRole("button", { name: "作废 default" }).click();
    await expect(shop.getByText("还没有可用的 token。")).toBeVisible();
    expect(() => cli("--project", "shop", "check")).toThrow(/HTTP 401/);
    await shop.getByLabel("商城 新 token 名称").fill("笔记本");
    await shop.getByRole("button", { name: "新建 token" }).click();
    expect(sh("-c", await shop.getByLabel("Agent 安装命令").inputValue())).toContain("OK: project 'shop'");

    await page.getByRole("button", { name: "退出登录" }).click();
    await expect(page).toHaveURL(`${origin}/login`);
    expect((await page.request.get(`${origin}/api/v1/projects`)).status()).toBe(401);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});
