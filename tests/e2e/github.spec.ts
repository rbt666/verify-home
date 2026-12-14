import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect as baseExpect, test } from "@playwright/test";

// Handing back takes several requests to GitHub.
const expect = baseExpect.configure({ timeout: 20_000 });

const repository = process.env.VERIFY_GITHUB_REPO;
const token = process.env.GH_TOKEN;
const site = (process.env.VERIFY_DEMO_URL ?? "http://127.0.0.1:4089/").replace(/\/$/u, "");

// Writes to a real repository, so it runs only when asked to:
// VERIFY_GITHUB_REPO=you/verify-home-data GH_TOKEN=... pnpm exec playwright test github
test("GitHub mode: install, push, connect, review, read the feedback, second round", async ({ page }) => {
  test.skip(!repository || !token, "set VERIFY_GITHUB_REPO and GH_TOKEN");
  test.setTimeout(120_000);
  const home = mkdtempSync(join(tmpdir(), "verify-home-github-"));
  mkdirSync(join(home, ".claude"));
  const env = { PATH: process.env.PATH!, HOME: home, GH_TOKEN: token! };
  const run = (command: string, ...args: string[]) =>
    execFileSync(command, args, { env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const cli = (...args: string[]) => run("sh", join(home, ".claude/skills/verify-home/scripts/verify-home.sh"), ...args);
  const slug = `e2e-${Date.now()}`;
  const item = (key: string, text: string) => ({ key, title: `标题 ${key}`, fields: [{ label: "动作", text }] });
  const push = (loginText: string) => {
    const file = join(home, "checklist.json");
    writeFileSync(
      file,
      JSON.stringify({ slug, title: "端到端“测试”", requirementKey: "E2E", groups: [{ key: "g", title: "组", risk: "crit", items: [item("login", loginText), item("logout", "退出")] }] }, null, 2)
    );
    return JSON.parse(cli("push", file)) as { checklistUrl: string; publicRepository: boolean };
  };
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (/Content Security Policy/u.test(message.text())) problems.push(message.text());
  });

  try {
    // The command shown on the page, plus the repository to use.
    await page.goto(`${site}/#/connect`);
    const command = await page.locator("pre").innerText();
    expect(run("sh", "-c", `${command} ${repository}`)).toContain(`uses https://github.com/${repository}`);
    const { checklistUrl, publicRepository } = push("登录");
    expect(checklistUrl).toBe(`${site}/#/${repository}/${slug}`);
    expect(typeof publicRepository).toBe("boolean");

    await page.goto(checklistUrl);
    await expect(page.getByLabel("仓库")).toHaveValue(repository!);
    await page.getByLabel("令牌").fill("github_pat_wrong");
    await page.getByRole("button", { name: "连接" }).click();
    await expect(page.getByRole("alert")).toContainText("不认这个令牌");
    await page.getByLabel("令牌").fill(token!);
    await page.getByRole("button", { name: "连接" }).click();

    await expect(page.getByRole("heading", { name: "端到端“测试”" })).toBeVisible();
    await page.getByRole("button", { name: "未通过", exact: true }).first().click();
    await page.getByRole("button", { name: "通过", exact: true }).nth(1).click();
    await page.locator('input[type="file"]').first().setInputFiles("docs/images/checklist-phone.png");
    await expect(page.getByAltText("标题 login 验收截图")).toBeVisible();

    // A reload keeps what was not handed back; the agent does not see it yet.
    await page.reload();
    await expect(page.getByRole("button", { name: "未通过", exact: true }).first()).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => page.getByAltText("标题 login 验收截图").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    expect(JSON.parse(cli("feedback", slug)).submittedAt).toBeNull();

    await page.getByLabel("标题 login 记录").fill("登录按钮没反应");
    await page.getByRole("button", { name: "交给 agent" }).click();
    await expect(page.getByText(`${slug} 验收完了`)).toBeVisible();
    const feedback = JSON.parse(cli("feedback", slug));
    expect(feedback).toMatchObject({ counts: { pending: 0, passed: 1, failed: 1, skipped: 0 }, items: [{ key: "login", note: "登录按钮没反应" }] });
    const screenshot = cli("screenshot", feedback.items[0].screenshots[0].path).trim();
    expect(readFileSync(screenshot).equals(readFileSync("docs/images/checklist-phone.png"))).toBe(true);

    expect(feedback.roundId).toMatch(/^[0-9a-f]{32}$/u);
    push("已修复，再登录一次");
    expect(JSON.parse(cli("feedback", slug)).roundId).not.toBe(feedback.roundId);
    expect(JSON.parse(cli("feedback", slug)).submittedAt).toBeNull();
    await page.reload();
    await expect(page.getByText("尚未交接")).toBeVisible();
    await expect(page.getByRole("button", { name: "未通过", exact: true }).first()).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByRole("button", { name: "通过", exact: true }).nth(1)).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("link", { name: "全部验收单" }).click();
    await expect(page.getByRole("link", { name: slug })).toBeVisible();

    // A published page runs its scripts but cannot reach the token.
    const html = join(home, "demo.html");
    writeFileSync(html, "<h1>你好</h1><p></p><script>let r;try{r=localStorage.length}catch{r='blocked'}document.querySelector('p').textContent=r</script>");
    await page.goto(JSON.parse(cli("preview", html, 'A "quoted" title')).previewUrl);
    await expect(page.frameLocator("iframe").locator("h1")).toHaveText("你好");
    await expect(page.frameLocator("iframe").locator("p")).toHaveText("blocked");

    await page.getByRole("button", { name: "断开" }).click();
    expect(await page.evaluate((value) => JSON.stringify(localStorage).includes(value), token!)).toBe(false);
    expect(problems).toEqual([]);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test("frame.html shows nothing outside a sandbox", async ({ page }) => {
  test.skip(Boolean(process.env.VERIFY_SETUP_URL), "covers the static site, not a deployment");
  await page.goto(`${site}/`);
  const result = await page.evaluate(async () => {
    const frame = document.createElement("iframe");
    frame.src = "./frame.html";
    document.body.append(frame);
    await new Promise((resolve) => (frame.onload = resolve));
    frame.contentWindow!.postMessage("<h1>injected</h1>", "*");
    await new Promise((resolve) => setTimeout(resolve, 200));
    return frame.contentDocument!.querySelector("h1");
  });
  expect(result).toBeNull();
});
