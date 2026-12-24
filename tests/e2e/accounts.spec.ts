import { test, expect } from "@playwright/test";
import { twoStepCode } from "../../packages/core/src/two-step";
import { register, signIn } from "./support";
test("register, update workspace, create and switch workspace, log out and back in", async ({
  page,
}) => {
  const { email, password } = await register(
    page,
    "Browser Business",
    "Browser Owner",
  );
  await expect(
    page.getByRole("heading", { name: "Welcome, Browser." }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page
    .getByLabel("Workspace name", { exact: true })
    .fill("Updated Business");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status")).toHaveText("Workspace updated.");
  await page.getByLabel("New workspace name").fill("Second Workspace");
  await page
    .getByRole("button", { name: "Create workspace", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("Workspace created.");
  await page
    .getByLabel("Workspace", { exact: true })
    .selectOption({ label: "Second Workspace" });
  await expect(page.getByLabel("Workspace name", { exact: true })).toHaveValue(
    "Second Workspace",
  );
  await page.getByRole("link", { name: "Team", exact: true }).click();
  await expect(
    page.getByRole("cell", { name: email, exact: false }),
  ).toBeVisible();
  await expect(
    page.getByText(/plan has room for 1 person in your team/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Toggle theme" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/login/);
  // The next page opens in the theme that was chosen.
  await expect(page.locator("html")).toHaveClass(/dark/);
  await signIn(page, email, password);
  await expect(
    page.getByRole("heading", { name: "Welcome, Browser." }),
  ).toBeVisible();
});
test("two-step sign-in shows the recovery codes, asks for a code and accepts each recovery code once", async ({
  page,
}) => {
  test.setTimeout(60000);
  const { email, password } = await register(page, "Careful Business");
  await page.getByRole("link", { name: "Security", exact: true }).click();
  await page.getByRole("button", { name: "Turn on two-step sign-in" }).click();
  const window = page.getByRole("dialog");
  await window.getByLabel("Password", { exact: true }).fill(password);
  await window.getByRole("button", { name: "Continue" }).click();
  await expect(window.getByRole("img", { name: /QR code/ })).toBeVisible();
  const link = await window
    .getByRole("link", {
      name: "Open my authenticator app",
      includeHidden: true,
    })
    .getAttribute("href");
  const secret = new URL(link!).searchParams.get("secret")!,
    now = () => Math.floor(Date.now() / 30000);
  await window
    .getByLabel("6-digit code from the app")
    .fill(twoStepCode(secret, now()));
  await window
    .getByRole("button", { name: "Check the code and turn on" })
    .click();
  // The codes stay on the screen until the person says that they are saved.
  await expect(window.getByRole("listitem")).toHaveCount(8);
  await page.waitForLoadState("networkidle");
  const recovery = await window.getByRole("listitem").first().innerText();
  await window.getByRole("button", { name: "I have saved them" }).click();
  await expect(page.getByText(/^On since/)).toBeVisible();
  const signOut = async () => {
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/login/);
    await signIn(page, email, password);
    await expect(
      page.getByRole("heading", { name: "Enter your code" }),
    ).toBeVisible();
  };
  const answer = async (code: string) => {
    await page.getByLabel("6-digit code").fill(code);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
  };
  await signOut();
  await answer("000000");
  await expect(
    page.getByRole("alert").filter({ hasText: /code/i }),
  ).toBeVisible();
  await answer(recovery);
  await page.waitForURL("**/dashboard", { timeout: 20000 });
  await signOut();
  await answer(recovery);
  await expect(
    page.getByRole("alert").filter({ hasText: /code/i }),
  ).toBeVisible();
  // One step ahead, because the code of this moment may be the one used above.
  await answer(twoStepCode(secret, now() + 1));
  await page.waitForURL("**/dashboard", { timeout: 20000 });
});
test("signing out the other devices works at once", async ({
  page,
  browser,
}) => {
  const { email, password } = await register(page, "Two Devices");
  const context = await browser.newContext(),
    phone = await context.newPage();
  await signIn(phone, email, password);
  await phone.waitForURL("**/dashboard", { timeout: 20000 });
  await page.goto("/dashboard/security");
  await page.getByRole("button", { name: "Sign out all others" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Sign out/ })
    .click();
  await expect(
    page.getByRole("button", { name: "Sign out all others" }),
  ).toHaveCount(0);
  await phone.reload();
  await expect(phone).toHaveURL(/login/, { timeout: 20000 });
  await context.close();
});
test("mobile navigation stays usable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, "owner@lotus.example");
  await expect(
    page.getByRole("heading", { name: "Welcome, Priya." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("link", { name: "Team", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your team" })).toBeVisible();
});
