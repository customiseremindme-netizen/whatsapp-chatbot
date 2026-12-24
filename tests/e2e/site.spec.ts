import { test, expect } from "@playwright/test";
import { createAccount, unique } from "./support";
test("a visitor finishes the sample chat and gets that chatbot, under the business name typed there", async ({
  page,
}) => {
  test.setTimeout(60000);
  const business = `Lotus Prints ${unique()}`;
  await page.goto("/");
  await page.getByLabel("Try it with your business name").fill(business);
  const chat = page.getByRole("log", { name: "Sample chat" }),
    use = page.getByRole("link", { name: "Use this chatbot for my business" });
  await page.getByLabel("Your answer as a customer").fill("Ananya Sharma");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(chat.getByText("Ananya Sharma")).toBeVisible();
  // The remaining questions are answered by pressing the first suggestion.
  const suggestions = page
    .locator("form")
    .filter({ has: page.getByLabel("Your answer as a customer") })
    .locator("xpath=preceding-sibling::div[1]")
    .getByRole("button");
  while (!(await use.isVisible())) {
    await expect(suggestions.first().or(use)).toBeVisible();
    if (await suggestions.count()) await suggestions.first().click();
    await expect(suggestions).toHaveCount(0);
  }
  await expect(page.getByText("Saved to leads")).toBeVisible();
  await use.click();
  await expect(page.getByLabel("Business name")).toHaveValue(business);
  await createAccount(page);
  await page.waitForURL("**/dashboard", { timeout: 20000 });
  await expect(
    page.getByRole("heading", { name: /^“.+ Bot” is ready$/ }),
  ).toBeVisible();
  await expect(page.getByLabel("Workspace", { exact: true })).toContainText(
    business,
  );
});
test("a visitor picks a paid plan, signs up and lands one step before the payment", async ({
  page,
}) => {
  test.setTimeout(60000);
  await page.goto("/pricing");
  await page.getByRole("link", { name: "Start with STARTER" }).first().click();
  await expect(page.getByText(/You chose STARTER/)).toBeVisible();
  await createAccount(page, { business: `Paid from start ${unique()}` });
  await expect(
    page.getByRole("heading", { name: "Your plan, STARTER, is one step away" }),
  ).toBeVisible({ timeout: 20000 });
  await page.getByRole("button", { name: "Go to payment" }).click();
  await page.getByRole("button", { name: "Pretend to pay" }).click();
  await expect(page.getByText(/Payment received for STARTER/)).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "STARTER", exact: true, level: 2 }),
  ).toBeVisible();
});
test("the browser runs only scripts from this website, also on a page it loads in advance", async ({
  request,
}) => {
  for (const purpose of ["navigate", "prefetch"]) {
    const page = await request.get("/", { headers: { Purpose: purpose } }),
      policy = page.headers()["content-security-policy"] ?? "",
      nonce = policy.match(/script-src 'self' 'nonce-([^']+)'/)?.[1];
    expect(nonce).toBeTruthy();
    expect(await page.text()).toContain(`nonce="${nonce}"`);
  }
});
test("sign-up explains mistakes next to the field and keeps what was typed", async ({
  page,
}) => {
  await page.goto("/register");
  await page.getByLabel("Email address").fill("someone@gmial.com");
  await page.getByRole("button", { name: "someone@gmail.com" }).click();
  await expect(page.getByLabel("Email address")).toHaveValue(
    "someone@gmail.com",
  );
  await page.getByLabel("Password", { exact: true }).fill("short");
  await page.getByRole("button", { name: "Create my free account" }).click();
  await expect(page.getByLabel("Your name")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(page.getByLabel("Email address")).toHaveValue(
    "someone@gmail.com",
  );
});
