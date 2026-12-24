import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import {
  executeInbound,
  processScheduledExecutions,
} from "../../packages/core/src/engine";
import { createDatabase } from "../../packages/database/src";
import {
  flowProblems,
  flowTemplates,
  makeNode,
  rehearse,
  type Flow,
  type InteractiveMessage,
  type Rehearsal,
} from "../../packages/shared/src";
type Input = Parameters<typeof rehearse>[2];
const db = createDatabase(),
  tenants: string[] = [];
afterAll(async () => {
  await db.tenant.deleteMany({ where: { id: { in: tenants } } });
  await db.$disconnect();
});
/** A chat with the engine that answers real customers. */
async function realChat(flow: Flow) {
  const { id: tenantId } = await db.tenant.create({
    data: { name: "Rehearsal test" },
  });
  tenants.push(tenantId);
  const contact = await db.contact.create({
    data: { tenantId, name: "Customer", phone: "+919876543210" },
  });
  const conversation = await db.conversation.create({
    data: { tenantId, contactId: contact.id, lastInboundAt: new Date() },
  });
  const { id: flowId } = await db.botFlow.create({
    data: { tenantId, name: "Rehearsal", draft: flow, publishedVersion: 1 },
  });
  await db.botFlowVersion.create({
    data: { tenantId, flowId, number: 1, data: flow },
  });
  const messages = () =>
    db.message.findMany({ where: { tenantId }, orderBy: { sequence: "asc" } });
  return async (input: Input) => {
    if (input === "continue") {
      await db.botExecution.updateMany({
        where: { tenantId },
        data: { wakeAt: new Date(0) },
      });
      await processScheduledExecutions(db);
    } else {
      // Choices count only after WhatsApp has taken the message.
      await db.message.updateMany({
        where: { tenantId },
        data: { status: "SENT" },
      });
      const menu = (await messages()).filter((m) => m.interactive).at(-1);
      await db.$transaction((tx) =>
        executeInbound(
          tx,
          {
            id: randomUUID(),
            tenantId,
            text: input.text,
            simulationFlowId: flowId,
            ...(input.optionId && menu
              ? { reply: { messageId: menu.id, optionId: input.optionId } }
              : {}),
          },
          conversation.id,
          contact.id,
        ),
      );
    }
    const execution = await db.botExecution.findFirstOrThrow({
      where: { tenantId },
      include: { lead: true, contact: true },
    });
    return {
      said: (await messages()).map(({ text, interactive }) => ({
        text,
        options: (interactive as InteractiveMessage | null)?.options,
      })),
      at: execution.currentNode,
      state: execution.status,
      values: execution.variables,
      tags: execution.contact.tags,
      leadSaved: !!execution.lead,
    };
  };
}
const shown = ({ lines, ...rest }: Rehearsal) => ({
  ...rest,
  said: lines
    .filter((line) => line.from === "chatbot")
    .map(({ text, options }) => ({ text, options })),
});
/** Answers every question until the chat is over, and compares after each message. */
async function compare(flow: Flow, answer: (step: string) => Input[]) {
  const send = await realChat(flow),
    kinds = new Set<string>();
  let play: Rehearsal | null = null,
    waiting: Input[] = [{ text: "Hi" }];
  while (waiting.length) {
    for (const input of waiting) {
      play = rehearse(flow, play, input);
      expect(await send(input)).toEqual(shown(play));
      kinds.add(flow.nodes.find((n) => n.id === play!.at)!.type);
    }
    waiting =
      play!.state === "SLEEPING"
        ? [{ text: "Are you there?" }, "continue"]
        : play!.state === "WAITING"
          ? answer(play!.at)
          : [];
  }
  return play!;
}
describe("the test on the screen says exactly what customers will read", () => {
  it.concurrent.each(flowTemplates.map(({ id, flow }) => [id, flow] as const))(
    "%s",
    async (_, flow) => {
      const end = await compare(flow, (id) => {
        const { inputKind } = flow.nodes.find((n) => n.id === id)!.data;
        return inputKind === "email"
          ? [{ text: "at my shop" }, { text: " ravi@example.com " }]
          : inputKind === "number"
            ? [{ text: "many" }, { text: "125" }]
            : [{ text: "  Ravi & Sons {{phone}} " }];
      });
      expect(["COMPLETED", "HANDOFF"]).toContain(end.state);
    },
  );
  const everything: Flow = {
    schemaVersion: 1,
    nodes: [
      makeNode("start", "start", 0, 0),
      makeNode("name", "ask", 0, 0, {
        text: "Your name?",
        variable: "name",
      }),
      makeNode("kind", "list", 0, 0, {
        text: "Hello {{name}}, shop or home?",
        variable: "kind",
        options: [
          { id: "shop", title: "For my shop" },
          { id: "home", title: "For my home" },
        ],
      }),
      makeNode("isShop", "condition", 0, 0, {
        variable: "kind",
        operator: "equals",
        value: "shop",
      }),
      makeNode("tag", "apply_tag", 0, 0, { value: "Wholesale" }),
      makeNode("quantity", "ask", 0, 0, {
        text: "How many?",
        variable: "quantity",
        inputKind: "number",
      }),
      makeNode("many", "condition", 0, 0, {
        variable: "quantity",
        operator: "gte",
        value: "100",
      }),
      makeNode("team", "handoff", 0, 0),
      makeNode("untag", "remove_tag", 0, 0, { value: "Wholesale" }),
      makeNode("note", "set_variable", 0, 0, {
        variable: "note",
        value: "{{name}}: {{kind}}",
      }),
      makeNode("pause", "delay", 0, 0, { delaySeconds: 120 }),
      makeNode("noted", "condition", 0, 0, {
        variable: "note",
        operator: "contains",
        value: "MY HOME",
      }),
      makeNode("time", "buttons", 0, 0, {
        text: "When, {{missing}}?",
        variable: "time",
        options: [
          { id: "now", title: "Now" },
          { id: "later", title: "Later" },
        ],
      }),
      makeNode("given", "condition", 0, 0, {
        variable: "quantity",
        operator: "exists",
      }),
      makeNode("lead", "create_lead", 0, 0),
      makeNode("thanks", "text", 0, 0, { text: "{{note}}, {{time}}." }),
      makeNode("end", "end", 0, 0),
      makeNode("other", "end", 0, 0),
    ],
    edges: [
      ["start", "name"],
      ["name", "kind"],
      ["kind", "isShop", "option:shop"],
      ["kind", "isShop", "option:home"],
      ["isShop", "tag", "true"],
      ["isShop", "note", "false"],
      ["tag", "quantity"],
      ["quantity", "many"],
      ["many", "team", "true"],
      ["many", "untag", "false"],
      ["untag", "note"],
      ["note", "pause"],
      ["pause", "noted"],
      ["noted", "time", "true"],
      ["noted", "given", "false"],
      ["time", "thanks", "option:now"],
      ["time", "lead", "option:later"],
      ["given", "lead", "true"],
      ["given", "other", "false"],
      ["lead", "thanks"],
      ["thanks", "end"],
    ].map(([source, target, sourceHandle], index) => ({
      id: String(index),
      source: source!,
      target: target!,
      ...(sourceHandle ? { sourceHandle } : {}),
    })),
  };
  it.concurrent.each([
    ["a large order goes to the team", "shop", "250", "", "HANDOFF", false],
    ["a small order is saved", "shop", "5", "", "COMPLETED", true],
    ["a home order picks a time", "home", "", "later", "COMPLETED", true],
    ["another time skips the lead", "home", "", "now", "COMPLETED", false],
  ] as const)(
    "every kind of step: %s",
    async (_, kind, quantity, time, state, leadSaved) => {
      expect(flowProblems(everything)).toEqual([]);
      const end = await compare(everything, (id) =>
        id === "name"
          ? [{ text: "Ravi" }]
          : id === "quantity"
            ? [{ text: "-1" }, { text: quantity }]
            : [
                // Typing instead of tapping, and a choice that does not exist.
                { text: "For my shop" },
                { text: "Old menu", optionId: "gone" },
                {
                  text: "Tapped",
                  optionId: id === "kind" ? kind : time,
                },
              ],
      );
      expect(end).toMatchObject({ state, leadSaved });
    },
  );
});
