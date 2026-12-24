import { test, expect, type Locator, type Page } from "@playwright/test";
import { makeNode, type Flow } from "../../packages/shared/src";
import { register, unique, useWorker } from "./support";
useWorker();
test.setTimeout(90000);
/** Opens a new chatbot, from a ready one or from a file that somebody saved before. */
async function newChatbot(page: Page, template: string, flow?: Flow) {
  await page
    .getByRole("link", { name: "Chatbot Builder", exact: true })
    .click();
  await page.getByRole("button", { name: "New chatbot" }).first().click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: new RegExp(`^${template}`) })
    .click();
  await expect(page.getByLabel("Chatbot name")).toHaveValue(template);
  if (flow)
    await page.locator('input[type="file"]').setInputFiles({
      name: "chatbot.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(flow)),
    });
}
const step = (page: Page, id: string) =>
  page.locator(`.react-flow__node[data-id="${id}"]`);
const saved = (page: Page) =>
  expect(page.getByText("Draft saved", { exact: true })).toBeVisible({
    timeout: 15000,
  });
async function publishAndTest(page: Page) {
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText(
    "Version 1 is published and answers customers.",
  );
  await page.getByRole("button", { name: "Test", exact: true }).click();
  await page.getByRole("button", { name: "Published", exact: true }).click();
}
async function say(page: Page, text: string) {
  await page.getByLabel("Write as a customer").fill(text);
  await page.getByRole("button", { name: "Send as a customer" }).click();
}
test("edit and publish a chatbot, answer it as a customer, find the lead and the chat", async ({
  page,
}) => {
  await register(page, `Flow ${unique()}`, "Flow Owner");
  await newChatbot(page, "Quotation Request Bot");
  await page.getByLabel("Chatbot name").fill("Visual quotation flow");
  await step(page, "welcome").click();
  await page
    .getByLabel("Message", { exact: true })
    .fill("Welcome from the visual builder!");
  await saved(page);
  await step(page, "name").click();
  await page.getByLabel("Unit").selectOption("minutes");
  await page.getByLabel("Stop waiting after").fill("2");
  await saved(page);
  await publishAndTest(page);
  const chat = page.getByRole("log", { name: "Test chat" });
  await say(page, "Hi");
  await expect(chat.getByText("Welcome from the visual builder!")).toBeVisible({
    timeout: 15000,
  });
  await expect(chat.getByText("What is your name?")).toBeVisible();
  await expect(page.getByText(/^Waits until/)).toBeVisible();
  await say(page, "Ananya");
  await expect(chat.getByText("What do you need?")).toBeVisible({
    timeout: 15000,
  });
  await say(page, "Printed cartons");
  await expect(chat.getByText("What quantity do you need?")).toBeVisible({
    timeout: 15000,
  });
  await say(page, "125");
  const thanks =
    "Thanks Ananya. Your request for 125 × Printed cartons has been recorded.";
  await expect(
    page.getByText("The chatbot is done", { exact: true }),
  ).toBeVisible({ timeout: 15000 });
  await expect(chat.getByText(thanks)).toBeVisible();
  await page.getByRole("link", { name: "Open this chat in the inbox" }).click();
  await expect(
    page.getByRole("region", { name: "Chat with Ananya" }).getByText(thanks),
  ).toBeVisible();
  await page.getByRole("link", { name: "Leads", exact: true }).click();
  await expect(page.getByRole("cell", { name: /^Ananya/ })).toBeVisible();
  await expect(page.getByText("Printed cartons").first()).toBeVisible();
  await page.getByLabel("Lead stage for Ananya").selectOption("QUALIFIED");
  await expect(page.getByLabel("Lead stage for Ananya")).toHaveValue(
    "QUALIFIED",
  );
  await page.getByRole("link", { name: "Inbox", exact: true }).click();
  await page.getByRole("button", { name: /^Ananya/ }).click();
  await page.getByRole("button", { name: "Take over", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Back to chatbot" }),
  ).toBeVisible();
});
test("a pause ends by itself, without another customer message", async ({
  page,
}) => {
  await register(page, `Timer ${unique()}`);
  await newChatbot(page, "Welcome Bot", {
    schemaVersion: 1,
    nodes: [
      makeNode("start", "start", 0, 0),
      makeNode("delay", "delay", 0, 120, { delaySeconds: 60 }),
      makeNode("reply", "text", 0, 240, { text: "Your scheduled follow-up" }),
      makeNode("end", "end", 0, 360),
    ],
    edges: [
      { id: "1", source: "start", target: "delay" },
      { id: "2", source: "delay", target: "reply" },
      { id: "3", source: "reply", target: "end" },
    ],
  });
  await step(page, "delay").click();
  await page.getByLabel("Unit").selectOption("seconds");
  await page.getByLabel("How long?").fill("5");
  await saved(page);
  await publishAndTest(page);
  await say(page, "Hi");
  await expect(page.getByText(/^Goes on at/)).toBeVisible({ timeout: 15000 });
  await expect(
    page.getByText("The chatbot is done", { exact: true }),
  ).toBeVisible({ timeout: 15000 });
  await expect(
    page
      .getByRole("log", { name: "Test chat" })
      .getByText("Your scheduled follow-up"),
  ).toBeVisible();
});
test("a tapped choice follows its own way", async ({ page }) => {
  await register(page, `Menu ${unique()}`);
  await newChatbot(page, "Welcome Bot", {
    schemaVersion: 1,
    nodes: [
      makeNode("start", "start", 0, 0),
      makeNode("menu", "buttons", 0, 120, {
        text: "How can we help?",
        variable: "route",
        options: [
          { id: "quote", title: "Quote" },
          { id: "support", title: "Support" },
        ],
      }),
      makeNode("reply", "text", 0, 240, { text: "Selected {{route}}" }),
      makeNode("end", "end", 0, 360),
      makeNode("handoff", "handoff", 280, 240),
    ],
    edges: [
      { id: "1", source: "start", target: "menu" },
      {
        id: "2",
        source: "menu",
        target: "reply",
        sourceHandle: "option:quote",
      },
      {
        id: "3",
        source: "menu",
        target: "handoff",
        sourceHandle: "option:support",
      },
      { id: "4", source: "reply", target: "end" },
    ],
  });
  await step(page, "menu").click();
  await page.getByLabel("Choice 1", { exact: true }).fill("Get quotation");
  await saved(page);
  await publishAndTest(page);
  const chat = page.getByRole("log", { name: "Test chat" });
  await say(page, "Hi");
  const choice = chat.getByRole("button", {
    name: "Get quotation",
    exact: true,
  });
  await expect(choice).toBeVisible({ timeout: 15000 });
  await choice.click();
  await expect(
    page.getByText("The chatbot is done", { exact: true }),
  ).toBeVisible({ timeout: 15000 });
  await expect(chat.getByText("Selected Get quotation")).toBeVisible();
});
test("build with the step list, test the draft before publishing, undo and come back to it", async ({
  page,
}) => {
  await register(page, `Draft ${unique()}`);
  await newChatbot(page, "Lead Generation Bot");
  const steps = page.locator(".react-flow__node"),
    before = await steps.count();
  await page.getByRole("button", { name: "Test", exact: true }).click();
  const chat = page.getByRole("log", { name: "Test chat" });
  await expect(chat.getByText("What is your name?")).toBeVisible();
  await say(page, "Ravi");
  await expect(chat.getByText("What is your email address?")).toBeVisible();
  await say(page, "not an email");
  await expect(chat.getByText(/complete email address/)).toBeVisible();
  await say(page, "ravi@example.com");
  await expect(chat.getByText("The chatbot is done.")).toBeVisible();
  await expect(chat.getByText("You get this lead:")).toBeVisible();
  await page.getByRole("button", { name: "Close the test" }).click();
  // Nothing of this test was saved.
  await page
    .getByRole("complementary")
    .last()
    .getByRole("button", { name: /^Send a message/ })
    .click();
  await expect(steps).toHaveCount(before + 1);
  await page.getByLabel("Message", { exact: true }).fill("One more thing");
  await saved(page);
  await page.reload();
  await expect(steps).toHaveCount(before + 1);
  await expect(page.getByText("One more thing")).toBeVisible();
  await page.getByText("One more thing").click();
  await page.getByRole("button", { name: "Delete step" }).click();
  await expect(steps).toHaveCount(before);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(steps).toHaveCount(before + 1);
  await page.getByRole("link", { name: "Leads", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "No leads yet" }),
  ).toBeVisible();
});
test("a step can be dropped behind another one, or dropped loose and connected by hand", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await register(page, `Drop ${unique()}`);
  await newChatbot(page, "Lead Generation Bot");
  const steps = page.locator(".react-flow__node"),
    lines = page.locator(".react-flow__edge"),
    question = steps.filter({ hasText: "What is your name?" });
  await expect(question).toBeVisible();
  const before = [await steps.count(), await lines.count()] as const;
  const list = page.getByRole("complementary", { name: "Steps and settings" });
  await list.getByRole("button", { name: /^Send a message/ }).dragTo(question);
  await expect(steps).toHaveCount(before[0] + 1);
  await expect(lines).toHaveCount(before[1] + 1);
  await page.getByLabel("Message", { exact: true }).fill("Nice to meet you!");
  await saved(page);
  await page.getByRole("button", { name: "Test", exact: true }).click();
  const chat = page.getByRole("log", { name: "Test chat" });
  await expect(chat.getByText("What is your name?")).toBeVisible();
  await say(page, "Ravi");
  await expect(chat.getByText("Nice to meet you!")).toBeVisible();
  await expect(chat.getByText("What is your email address?")).toBeVisible();
  await page.getByRole("button", { name: "Close the test" }).click();

  await list.getByRole("button", { name: /^Ask a question/ }).dragTo(
    page.locator(".react-flow__pane"),
    // Beside the chatbot, where nothing stands.
    { targetPosition: { x: 130, y: 300 } },
  );
  await expect(steps).toHaveCount(before[0] + 2);
  await expect(lines).toHaveCount(before[1] + 1);
  await expect(page.getByText(/No step leads here/)).toBeVisible();
  const middle = async (handle: Locator) => {
    const { x, y, width, height } = (await handle.boundingBox())!;
    return [x + width / 2, y + height / 2] as const;
  };
  const loose = page.locator(".react-flow__node.selected");
  await page.mouse.move(...(await middle(loose.locator(".source"))));
  await page.mouse.down();
  await page.mouse.move(...(await middle(question.locator(".target"))), {
    steps: 8,
  });
  await page.mouse.up();
  await expect(lines).toHaveCount(before[1] + 2);

  // The + on a line also takes that line away.
  const id = await question.getAttribute("data-id");
  await page.locator(`[data-exit="${id}|"]`).click();
  await list.getByRole("button", { name: "Remove this connection" }).click();
  await expect(lines).toHaveCount(before[1] + 1);
  await expect(
    list.getByRole("button", { name: "Remove this connection" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(lines).toHaveCount(before[1] + 2);
});
