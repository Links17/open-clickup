import { test, expect, type Page } from "@playwright/test";

async function login(page: Page) {
  const res = await page.request.post("/api/auth/feishu/mock", {
    data: { openId: "e2e-user", name: "E2E User", email: "e2e@feishu.local" },
  });
  expect(res.ok()).toBeTruthy();
  await page.goto("/home");
}

test("redirects to /login when unauthenticated", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("link", { name: /飞书登录|Log in with Feishu/ })).toBeVisible();
});

test("logs in and renders the workspace", async ({ page }) => {
  await login(page);
  await expect(page.getByText("Product").first()).toBeVisible();
  await expect(page.getByText("Backlog").first()).toBeVisible();
});

test("creates a task that appears in the list", async ({ page }) => {
  await login(page);
  await page.locator("aside").getByText("Backlog", { exact: true }).click();
  await page.waitForURL(/\/l\//);
  const name = `E2E task ${Date.now()}`;
  await page.getByRole("button", { name: "Add Task" }).first().click();
  await page.getByPlaceholder("Task name").fill(name);
  await page.keyboard.press("Enter");
  await expect(page.getByText(name)).toBeVisible();
});

test("opens the Home / My Work view after login", async ({ page }) => {
  await login(page);
  await expect(page).toHaveURL(/\/home/);
});
