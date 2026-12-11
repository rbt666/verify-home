import { expect, test } from "@playwright/test";

test.skip(Boolean(process.env.VERIFY_SETUP_URL), "covers the static demo, not a deployment");

test("demo: find the bug, hand back, check the fix", async ({ page }) => {
  await page.goto(process.env.VERIFY_DEMO_URL ?? "http://127.0.0.1:4089/");
  const shop = page.frameLocator("iframe");
  const pass = page.getByRole("button", { name: "通过", exact: true });

  await shop.getByRole("button", { name: "支付" }).dblclick();
  await expect(shop.getByRole("listitem")).toHaveCount(2);

  await page.getByRole("button", { name: "未通过", exact: true }).first().click();
  await pass.nth(1).click();
  await pass.nth(2).click();
  await page.locator('input[type="file"]').first().setInputFiles("docs/images/checklist-phone.png");
  await expect(page.getByAltText("连点两次“支付”只下一单 验收截图")).toBeVisible();
  await page.getByLabel("连点两次“支付”只下一单 记录").fill("出现两个订单");
  await page.getByRole("button", { name: "交给 agent" }).click();

  const agent = page.getByRole("region", { name: "Agent 收到的结果" });
  await expect(agent).toContainText('"note": "出现两个订单"');
  await expect(agent).toContainText('"screenshots": 1');
  await agent.getByRole("button", { name: "看 Agent 修完后的下一轮" }).click();

  await expect(page.getByText("第 2 轮").first()).toBeVisible();
  await expect(pass.nth(0)).toHaveAttribute("aria-pressed", "false");
  await expect(pass.nth(1)).toHaveAttribute("aria-pressed", "true");
  await shop.getByRole("button", { name: "支付" }).dblclick();
  await expect(shop.getByRole("listitem")).toHaveCount(1);
  await page.waitForTimeout(700);
  await expect(shop.getByRole("listitem")).toHaveCount(1);

  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByRole("heading", { name: /You check/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Pass", exact: true }).nth(1)).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Pass", exact: true }).first().click();
  await page.getByRole("button", { name: "Hand back to agent" }).click();
  await expect(page.getByRole("link", { name: "Start with your own GitHub repository" })).toBeVisible();
});
