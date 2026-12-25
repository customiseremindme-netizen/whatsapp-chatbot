import { test, expect } from "@playwright/test";
import { createAccount, register, unique } from "./support";
test("a visitor sees prices, signs up, buys a plan and messages, then cancels", async ({
  page,
}) => {
  test.setTimeout(90000);
  const business = `Billing ${unique()}`;
  await page.goto("/pricing");
  await expect(
    page.getByRole("heading", { name: "STARTER", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Start free" }).first().click();
  await createAccount(page, { business });
  await page.waitForURL("**/dashboard", { timeout: 20000 });
  await page.getByRole("link", { name: "Plan and usage", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "FREE", exact: true, level: 2 }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Choose STARTER" }).click();
  await expect(
    page.getByRole("heading", { name: "Test payment" }),
  ).toBeVisible();
  await expect(page.getByText("₹999", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Pretend to pay" }).click();
  // The first thing the page says is the result, not that it is still waiting.
  const answer = page.getByText(/Payment received|Waiting for the payment/);
  await answer.waitFor();
  expect(await answer.innerText()).toContain("Payment received for STARTER");
  await expect(
    page.getByRole("heading", { name: "STARTER", exact: true, level: 2 }),
  ).toBeVisible();
  await expect(page.getByText(/Next payment: ₹999/)).toBeVisible();
  // The plan being paid for has no second buy button.
  await expect(page.getByRole("button", { name: /STARTER/ })).toHaveCount(0);

  await page.getByRole("button", { name: "Buy 1,000 extra messages" }).click();
  await page.getByRole("button", { name: "Pretend to pay" }).click();
  await expect(
    page.getByText("Plus 1,000 extra messages that do not expire."),
  ).toBeVisible();

  await page.getByRole("link", { name: "Receipt" }).first().click();
  await expect(
    page.getByRole("heading", { name: "Payment receipt" }),
  ).toBeVisible();
  await expect(page.getByText(business).last()).toBeVisible();
  await page.getByRole("link", { name: "← Plan and usage" }).click();

  // Asking first: going back changes nothing.
  await page.getByRole("button", { name: "Cancel automatic payment" }).click();
  await page.getByRole("button", { name: "Go back" }).click();
  await expect(page.getByText(/Next payment: ₹999/)).toBeVisible();
  await page.getByRole("button", { name: "Cancel automatic payment" }).click();
  await page.getByRole("button", { name: "Stop the payments" }).click();
  await expect(
    page.getByText("Automatic payment cancelled. You will not be charged"),
  ).toBeVisible();
  await expect(page.getByText(/The plan stays on until/)).toBeVisible();
});
test("a failed payment changes nothing", async ({ page }) => {
  await register(page, `Failed ${unique()}`);
  await page.goto("/dashboard/billing");
  await page.getByRole("button", { name: "Choose GROWTH" }).click();
  await page.getByRole("button", { name: "Pretend it failed" }).click();
  await expect(page.getByText(/The payment did not go through/)).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "FREE", exact: true, level: 2 }),
  ).toBeVisible();
});
test("a client whose plan is full is led to the next plan", async ({
  page,
}) => {
  await page.goto("/register?template=appointments");
  await createAccount(page, { business: `Full ${unique()}` });
  await page.waitForURL("**/dashboard", { timeout: 20000 });
  await page
    .getByRole("link", { name: "Chatbot Builder", exact: true })
    .click();
  await page.getByRole("button", { name: "New chatbot" }).click();
  const window = page.getByRole("dialog");
  await expect(window).toContainText("plan has room for 1 chatbot.");
  const next = window.getByRole("link", { name: /^Go to / }),
    plan = (await next.innerText()).slice("Go to ".length);
  await next.click();
  await expect(
    page.getByRole("heading", { name: `Your plan, ${plan}, is one step away` }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Team", exact: true }).click();
  await expect(page.getByRole("link", { name: /^Go to / })).toBeVisible();
});
test("a client can start connecting a number and sees a plain error", async ({
  page,
}) => {
  await register(page, `Number ${unique()}`);
  await page
    .getByRole("link", { name: "WhatsApp number", exact: true })
    .click();
  await page.getByLabel("Phone number ID").fill("123456789012345");
  await page.getByLabel("WhatsApp Business Account ID").fill("987654321098765");
  await page.getByLabel("App secret").fill("0".repeat(32));
  await page.getByLabel("Permanent access token").fill("not-a-real-token");
  await page.getByRole("button", { name: "Connect number" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: /Meta|WhatsApp/ }),
  ).toBeVisible({ timeout: 30000 });
  // What was typed stays, so the person can correct one box.
  await expect(page.getByLabel("Phone number ID")).toHaveValue(
    "123456789012345",
  );
});
