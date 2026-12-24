import { test, expect, type Page } from "@playwright/test";
import {
  createAccount,
  origin,
  register,
  signIn,
  signInAsAdmin,
  unique,
} from "./support";
const brand = (page: Page) =>
  page.evaluate(() =>
    document.documentElement.style.getPropertyValue("--brand").toUpperCase(),
  );
test("super admin edits the plans, and the name and colours of the site, without code", async ({
  page,
  browser,
}) => {
  test.setTimeout(60000);
  const original = await (
    await page.request.get("/api/v1/configuration")
  ).json();
  await signInAsAdmin(page);
  await expect(
    page.getByRole("heading", { name: "Super admin", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Plans", exact: true }).click();
  const name = `Browser plan ${unique()}`,
    window = page.getByRole("dialog"),
    price = window.getByLabel("Price for a month, before GST (₹)"),
    stop = window.getByLabel(/^Stop selling this plan/);
  await page.getByRole("button", { name: "Add a plan" }).click();
  await window.getByLabel("Plan name", { exact: true }).fill(name);
  await price.fill("1234.56");
  await window.getByRole("button", { name: "Create plan" }).click();
  await expect(page.getByRole("status")).toHaveText("Plan created.");
  const change = page.getByRole("button", { name: `Change ${name}` });
  await change.click();
  await expect(price).toHaveValue("1234.56");
  await price.fill("2499.99");
  await stop.check();
  await window.getByRole("button", { name: "Save plan" }).click();
  await expect(page.getByRole("status")).toHaveText("Plan saved.");
  // The address keeps the section, so a reload stays on Plans.
  await page.reload();
  await change.click();
  await expect(price).toHaveValue("2499.99");
  await expect(stop).toBeChecked();
  await window.getByRole("button", { name: "Close" }).click();
  try {
    await page
      .getByRole("link", { name: "Name and colours", exact: true })
      .click();
    // A colour shows at once, and is gone when the page is left without saving.
    await page.getByRole("button", { name: "Violet and mint" }).click();
    await expect.poll(() => brand(page)).toBe("#5B21B6");
    await page.getByRole("link", { name: "History", exact: true }).click();
    await expect
      .poll(() => brand(page))
      .toBe(original.primaryColor.toUpperCase());
    await page
      .getByRole("link", { name: "Name and colours", exact: true })
      .click();
    await page.getByLabel("Main colour", { exact: true }).fill("#115e59");
    await page
      .getByLabel("Product name", { exact: true })
      .fill("PortalFlow Admin Test");
    await page.getByRole("button", { name: "Save name and colours" }).click();
    await expect(page.getByRole("status")).toContainText(
      "Name and colours saved.",
    );
    await expect(
      page.getByRole("link", { name: "PortalFlow Admin Test", exact: true }),
    ).toBeVisible();
    const context = await browser.newContext(),
      visitor = await context.newPage();
    await expect(async () => {
      await visitor.goto(`${origin}/`);
      await expect(visitor).toHaveTitle(/PortalFlow Admin Test/, {
        timeout: 500,
      });
    }).toPass({ timeout: 10000 });
    expect(await brand(visitor)).toBe("#115E59");
    await context.close();
    await page.getByRole("link", { name: "History", exact: true }).click();
    await page.getByRole("button", { name: "Setup", exact: true }).click();
    await expect(
      page.getByRole("row", { name: /Name and colours changed/ }).first(),
    ).toContainText("Platform Administrator");
  } finally {
    const current = await (
      await page.request.get("/api/v1/configuration")
    ).json();
    const csrf = (await page.context().cookies()).find(
      (c) => c.name === "pf_csrf",
    )!.value;
    const restored = await page.request.patch("/api/v1/admin/configuration", {
      headers: { Origin: origin, "X-CSRF-Token": csrf },
      data: { ...original, revision: current.revision },
    });
    expect(restored.status()).toBe(200);
  }
});
test("ordinary business owner cannot use the super admin page", async ({
  page,
}) => {
  await signIn(page, "owner@lotus.example");
  await page.waitForURL("**/dashboard", { timeout: 20000 });
  await expect(
    page.getByRole("link", { name: "Super admin", exact: true }),
  ).toHaveCount(0);
  await page.goto("/admin");
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "Platform administrator access is required" }),
  ).toBeVisible();
});
test("admin gives a plan without payment and the owner sees an enforced contact limit", async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  const business = `Quota browser ${unique()}`,
    plan = `One contact ${unique()}`;
  await register(page, business);
  const context = await browser.newContext(),
    operator = await context.newPage();
  try {
    await signInAsAdmin(operator);
    await operator.getByRole("link", { name: "Plans", exact: true }).click();
    const window = operator.getByRole("dialog");
    await operator.getByRole("button", { name: "Add a plan" }).click();
    await window.getByLabel("Plan name", { exact: true }).fill(plan);
    await window.getByLabel("Contacts", { exact: true }).fill("1");
    await window.getByLabel("Team members", { exact: true }).fill("2");
    await window.getByRole("button", { name: "Create plan" }).click();
    await expect(operator.getByRole("status")).toHaveText("Plan created.");
    await operator.getByRole("link", { name: "Clients", exact: true }).click();
    await operator.getByLabel("Search clients").fill(business);
    await operator.getByRole("button", { name: `Manage ${business}` }).click();
    await window
      .getByLabel("Access plan", { exact: true })
      .selectOption({ label: plan });
    await window
      .getByLabel("Reason", { exact: true })
      .fill("Browser verified manual grant");
    await window.getByRole("button", { name: "Save plan access" }).click();
    await expect(operator.getByRole("status")).toContainText(
      `Saved. ${plan} is on until`,
    );
    await page
      .getByRole("link", { name: "Plan and usage", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: plan, exact: true, level: 2 }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Contacts", exact: true }).click();
    const add = page.getByRole("button", { name: "Add contact", exact: true });
    await add.click();
    await page.getByLabel("Name", { exact: true }).fill("Allowed");
    await page.getByLabel("Phone number").fill("+15555550801");
    await page
      .getByRole("button", { name: "Save contact", exact: true })
      .click();
    await expect(
      page.getByRole("cell", { name: "Allowed +15555550801" }),
    ).toBeVisible();
    // The page counts again after a change, which takes a moment.
    await expect(async () => {
      await page.keyboard.press("Escape");
      await add.click();
      await expect(page.getByRole("dialog")).toContainText(
        `The ${plan} plan has room for 1 contact.`,
        { timeout: 500 },
      );
    }).toPass();
    await page.keyboard.press("Escape");
    // The team has a free place, so the form is there. It waits for a confirmed address.
    await page.getByRole("link", { name: "Team", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Send invitation" }),
    ).toBeDisabled();
  } finally {
    // Take the test plan off sale, so it does not stay on the pricing page.
    const csrf = (await context.cookies()).find((c) => c.name === "pf_csrf");
    const plans = await (
      await operator.request.get(`${origin}/api/v1/admin/plans`)
    ).json();
    const created = plans.find((p: { name: string }) => p.name === plan);
    if (created && csrf) {
      const { id, currency, createdAt, updatedAt, ...values } = created;
      void [currency, createdAt, updatedAt];
      const archived = await operator.request.patch(
        `${origin}/api/v1/admin/plans/${id}`,
        {
          headers: { Origin: origin, "X-CSRF-Token": csrf.value },
          data: { ...values, archived: true },
        },
      );
      expect(archived.status()).toBe(200);
    }
    await context.close();
  }
});
test("the admin adds a client, records a bank transfer, gives messages and suspends the client", async ({
  page,
}) => {
  test.setTimeout(60000);
  const name = `Client ${unique()}`,
    status = page.getByRole("status");
  await signInAsAdmin(page);
  await expect(
    page.getByRole("heading", { name: "Setup checklist" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Clients", exact: true }).click();
  await page.getByRole("button", { name: "Add a client" }).click();
  await page.getByLabel("Client’s business name").fill(name);
  await page.getByLabel("Owner’s name").fill("Kiran Rao");
  await page.getByLabel("Owner’s email").fill(`client-${unique()}@example.com`);
  await page.getByRole("button", { name: "Add client", exact: true }).click();
  await expect(status).toContainText("Client added.");
  await page.getByLabel("Search clients").fill(name);
  await page.getByRole("button", { name: `Manage ${name}` }).click();
  const window = page.getByRole("dialog");
  await window.getByRole("button", { name: "Record a payment" }).click();
  await window.getByLabel("Plan", { exact: true }).selectOption("GROWTH");
  await expect(window.getByLabel("Amount before GST (₹)")).toHaveValue("2499");
  await window.getByLabel("Payment reference").fill("UPI 123456");
  await window.getByRole("button", { name: "Save payment" }).click();
  await expect(status).toContainText("GROWTH is on until");
  await window.getByRole("button", { name: "Extra messages" }).click();
  await window.getByLabel("Number of messages").fill("500");
  await window.getByLabel("Reason", { exact: true }).fill("Welcome gift");
  await window.getByRole("button", { name: "Save extra messages" }).click();
  await expect(status).toContainText("now has 500 extra messages");
  await window.getByRole("button", { name: "Suspend", exact: true }).click();
  await window.getByLabel("Reason", { exact: true }).fill("Asked for a break");
  await window.getByRole("button", { name: `Suspend ${name}` }).click();
  await expect(status).toContainText(`${name} is suspended`);
  await expect(window.getByText("Suspended", { exact: true })).toBeVisible();
  await window
    .getByLabel("Reason", { exact: true })
    .fill("Back from the break");
  await window.getByRole("button", { name: `Reactivate ${name}` }).click();
  await expect(status).toContainText(`${name} works again`);
  await window.getByRole("button", { name: "Close" }).click();
  await page.getByRole("link", { name: "Payments", exact: true }).click();
  await page.getByLabel("Search payments").fill(name);
  await expect(page.getByRole("row", { name })).toContainText("UPI 123456");
  // The history names the client, so everything done for one client can be found.
  await page.getByRole("link", { name: "History", exact: true }).click();
  await page.getByLabel("Search the history").fill(name);
  for (const entry of [
    "Client added",
    "Payment recorded",
    "Extra messages changed",
    "Client suspended",
    "Client works again",
  ])
    await expect(
      page.getByRole("row", { name: `${entry} · ${name}` }),
    ).toBeVisible();
});
test("a new business sees its own empty lists, not those of others", async ({
  page,
}) => {
  await page.goto("/register");
  await createAccount(page, { business: `Private ${unique()}` });
  await page.waitForURL("**/dashboard", { timeout: 20000 });
  for (const [link, empty] of [
    ["Contacts", "No contacts yet"],
    ["Leads", "No leads yet"],
    ["Inbox", "No chats here"],
  ]) {
    await page.getByRole("link", { name: link!, exact: true }).click();
    await expect(page.getByRole("heading", { name: empty! })).toBeVisible();
  }
});
