import { test, expect, type Page } from "@playwright/test";
const password = "BillingBrowser!2026";
async function register(page: Page, business: string, email: string) {
  await page.goto("/register");
  await page.getByLabel("Your name").fill("Meera Iyer");
  await page.getByLabel("Business name").fill(business);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page
    .getByRole("button", { name: "Create workspace", exact: true })
    .click();
  await page.waitForURL("**/dashboard", { timeout: 20000 });
}
test("a visitor sees prices, signs up, buys a plan and messages, then cancels", async ({
  page,
}) => {
  test.setTimeout(90000);
  const stamp = Date.now();
  await page.goto("/pricing");
  await expect(
    page.getByRole("heading", { name: "STARTER", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Start free" }).first().click();
  await register(page, `Billing ${stamp}`, `billing-${stamp}@example.com`);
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
  await expect(page.getByText(/Payment received for STARTER/)).toBeVisible();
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
  await expect(page.getByText(`Billing ${stamp}`).last()).toBeVisible();
  await page.getByRole("link", { name: "← Plan and usage" }).click();

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Cancel automatic payment" }).click();
  await expect(
    page.getByText("Automatic payment cancelled. You will not be charged"),
  ).toBeVisible();
  await expect(page.getByText(/The plan stays on until/)).toBeVisible();
});
test("a failed payment changes nothing", async ({ page }) => {
  const stamp = Date.now();
  await register(page, `Failed ${stamp}`, `failed-${stamp}@example.com`);
  await page.goto("/dashboard/billing");
  await page.getByRole("button", { name: "Choose GROWTH" }).click();
  await page.getByRole("button", { name: "Pretend it failed" }).click();
  await expect(page.getByText(/The payment did not go through/)).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "FREE", exact: true, level: 2 }),
  ).toBeVisible();
});
test("the admin adds a client, records a bank transfer and gives messages", async ({
  page,
}) => {
  test.setTimeout(60000);
  const name = `Client ${Date.now()}`;
  await page.goto("/login");
  await page.getByLabel("Email address").fill("admin@portalflow.example");
  await page
    .getByLabel("Password", { exact: true })
    .fill("LocalPortalFlow!2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/dashboard", { timeout: 20000 });
  await page.goto("/admin");
  await expect(
    page.getByRole("heading", { name: "Setup checklist" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Businesses", exact: true }).click();
  await page.getByRole("button", { name: "Add a client" }).click();
  await page.getByLabel("Client’s business name").fill(name);
  await page.getByLabel("Owner’s name").fill("Kiran Rao");
  await page
    .getByLabel("Owner’s email")
    .fill(`client-${Date.now()}@example.com`);
  await page.getByRole("button", { name: "Add client", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Client added.");
  const card = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
  await card.getByRole("button", { name: "Record a payment" }).click();
  await card.getByLabel("Plan", { exact: true }).selectOption("GROWTH");
  await expect(card.getByLabel("Amount before GST (₹)")).toHaveValue("2499");
  await card.getByLabel("Payment reference").fill("UPI 123456");
  await card.getByRole("button", { name: "Save payment" }).click();
  await expect(card.getByRole("status")).toContainText("GROWTH is on until");
  await card.getByRole("button", { name: "Extra messages" }).click();
  await card.getByLabel("Number of messages").fill("500");
  await card.getByLabel("Reason").fill("Welcome gift");
  await card.getByRole("button", { name: "Save extra messages" }).click();
  await expect(card.getByRole("status")).toContainText(
    "now has 500 extra messages",
  );
  await page.getByRole("button", { name: "Payments", exact: true }).click();
  await page.getByLabel("Search payments").fill(name);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("cell", { name, exact: true })).toBeVisible();
  await expect(page.getByText("UPI 123456")).toBeVisible();
});
test("a client can start connecting a number and sees a plain error", async ({
  page,
}) => {
  const stamp = Date.now();
  await register(page, `Number ${stamp}`, `number-${stamp}@example.com`);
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
