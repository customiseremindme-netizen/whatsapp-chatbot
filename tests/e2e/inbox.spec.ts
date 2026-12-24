import { test, expect } from "@playwright/test";
import { signIn, unique, useWorker } from "./support";
useWorker();
test("create a contact, receive a customer message, reply, take over and leave an internal note", async ({
  page,
}) => {
  await signIn(page, "owner@lotus.example");
  await page.waitForURL("**/dashboard", { timeout: 20000 });
  await expect(
    page.getByRole("heading", { name: "Welcome, Priya." }),
  ).toBeVisible();
  const phone = `+91${String(Date.now()).slice(-10)}`,
    name = `Inbox customer ${unique()}`;
  await page.getByRole("link", { name: "Contacts", exact: true }).click();
  await page.getByRole("button", { name: "Add contact" }).click();
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Phone number").fill(phone);
  await page.getByRole("button", { name: "Save contact" }).click();
  await expect(
    page.getByRole("cell", { name: `${name} ${phone}` }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Inbox", exact: true }).click();
  await expect(page.getByText("Live", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Test as a customer" })
    .first()
    .click();
  await page.getByLabel("Phone number of the customer").fill(phone);
  await page
    .getByLabel("What the customer writes")
    .fill("I would like a quotation");
  await page.getByRole("button", { name: "Send the test message" }).click();
  // The chat opens by itself as soon as the message has arrived.
  const chat = page.getByRole("region", { name: `Chat with ${name}` });
  await expect(
    chat.getByText("I would like a quotation", { exact: true }).last(),
  ).toBeVisible({ timeout: 20000 });
  await expect(
    page.getByRole("button", { name: new RegExp(name) }),
  ).toBeVisible();
  await page
    .getByLabel("Reply message")
    .fill("Our team can help with your quotation.");
  await page.getByRole("button", { name: "Send reply" }).click();
  await expect(
    chat
      .getByText("Our team can help with your quotation.", { exact: true })
      .last(),
  ).toBeVisible();
  await expect(chat.getByText(/Delivered/).last()).toBeVisible({
    timeout: 20000,
  });
  // Someone who replies has taken the chat over from the chatbot.
  await expect(
    page.getByRole("button", { name: "Back to chatbot" }),
  ).toBeVisible();
  await page
    .getByLabel("Internal note")
    .fill("Customer needs a quotation today");
  await page.getByRole("button", { name: "Add note" }).click();
  await expect(
    page.getByText("Customer needs a quotation today", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Back to chatbot" }).click();
  await expect(
    page.getByRole("button", { name: "Take over", exact: true }),
  ).toBeVisible();
});

test("on a phone the list and the chat take turns, and the contact page leads to the chat", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await signIn(page, "owner@lotus.example");
  await page.waitForURL("**/dashboard", { timeout: 20000 });
  await page.goto("/dashboard/inbox");
  const customer = page.getByRole("button", { name: /^Sample Customer/ });
  await customer.tap();
  const chat = page.getByRole("region", { name: "Chat with Sample Customer" });
  await expect(chat).toBeVisible();
  await expect(customer).toBeHidden();
  await page.getByRole("button", { name: "Customer details" }).tap();
  await expect(page.getByLabel("Internal note")).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).tap();
  await page.getByRole("button", { name: "Back to all chats" }).tap();
  await expect(chat).toBeHidden();
  await expect(customer).toBeVisible();
  await page.goto("/dashboard/contacts");
  await page.getByLabel("Search contacts").fill("Sample Customer");
  await page
    .getByRole("row", { name: /Sample Customer/ })
    .getByRole("link", { name: "Open chat" })
    .tap();
  await expect(chat).toBeVisible();
  // Nothing sticks out at the side.
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await context.close();
});
