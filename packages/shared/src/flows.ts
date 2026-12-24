import { z } from "zod";
export const nodeKinds = [
  "start",
  "text",
  "ask",
  "buttons",
  "list",
  "delay",
  "condition",
  "set_variable",
  "apply_tag",
  "remove_tag",
  "create_lead",
  "handoff",
  "end",
] as const;
export type NodeKind = (typeof nodeKinds)[number];
/** What an owner sees in place of the short codes. */
export const stepNames: Record<NodeKind, string> = {
  start: "Start",
  text: "Send a message",
  ask: "Ask a question",
  buttons: "Show buttons",
  list: "Show a list",
  delay: "Wait",
  condition: "Check an answer",
  set_variable: "Remember a value",
  apply_tag: "Add a tag",
  remove_tag: "Remove a tag",
  create_lead: "Save the lead",
  handoff: "Pass to my team",
  end: "End",
};
const key = z
  .string()
  .regex(/^[a-zA-Z][a-zA-Z0-9_]{0,49}$/)
  .refine((v) => !["constructor", "prototype", "__proto__"].includes(v));
export const flowNodeSchema = z
  .object({
    id: z.string().min(1).max(80),
    type: z.enum(nodeKinds),
    position: z.object({ x: z.number().finite(), y: z.number().finite() }),
    data: z
      .object({
        options: z
          .array(
            z
              .object({
                id: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/),
                title: z.string().trim().min(1).max(20),
              })
              .strict(),
          )
          .max(10)
          .default([]),
        label: z.string().max(100),
        text: z.string().max(4096).default(""),
        variable: z.string().max(50).default(""),
        value: z.string().max(1000).default(""),
        operator: z
          .enum(["equals", "contains", "exists", "gte"])
          .default("equals"),
        delaySeconds: z.number().int().min(1).max(604800).default(60),
        timeoutSeconds: z.number().int().min(1).max(86400).default(86400),
        inputKind: z.enum(["text", "email", "number"]).default("text"),
        trigger: z.enum(["first", "keyword"]).default("first"),
      })
      .strict(),
  })
  .strict();
export const flowSchema = z
  .object({
    schemaVersion: z.literal(1),
    nodes: z.array(flowNodeSchema).max(100),
    edges: z
      .array(
        z
          .object({
            id: z.string().min(1).max(100),
            source: z.string(),
            target: z.string(),
            sourceHandle: z
              .string()
              .regex(/^(true|false|option:[a-zA-Z][a-zA-Z0-9_]{0,39})$/)
              .nullable()
              .optional(),
          })
          .strict(),
      )
      .max(200),
  })
  .strict();
export type Flow = z.infer<typeof flowSchema>;
export type FlowNode = Flow["nodes"][number];
/** The name that the owner gave a step, or what the step does. */
export const stepName = ({ type, data }: Pick<FlowNode, "type" | "data">) =>
  !data.label || data.label === type.replaceAll("_", " ")
    ? stepNames[type]
    : data.label;
export interface FlowProblem {
  text: string;
  /** The step to open. Missing when the problem is about the whole chatbot. */
  nodeId?: string;
}
/** Everything that has to be corrected before a chatbot can answer customers. */
export function flowProblems(input: unknown): FlowProblem[] {
  const parsed = flowSchema.safeParse(input);
  if (!parsed.success)
    return parsed.error.issues.map((i) => ({
      text: `${i.path.join(".")}: ${i.message}`,
    }));
  const flow = parsed.data,
    problems: FlowProblem[] = [],
    add = (text: string, nodeId?: string) => problems.push({ text, nodeId }),
    ids = new Set(flow.nodes.map((n) => n.id));
  if (ids.size !== flow.nodes.length) add("Two steps have the same ID.");
  if (new Set(flow.edges.map((e) => e.id)).size !== flow.edges.length)
    add("Two connections have the same ID.");
  const starts = flow.nodes.filter((n) => n.type === "start");
  if (starts.length !== 1) add("A chatbot needs exactly one Start step.");
  for (const edge of flow.edges) {
    if (!ids.has(edge.source) || !ids.has(edge.target))
      add("A connection leads to a step that is gone.");
    if (edge.source === edge.target)
      add("A step cannot connect to itself.", edge.source);
  }
  for (const { id, type, data } of flow.nodes) {
    const outgoing = flow.edges.filter((e) => e.source === id),
      most = type === "buttons" ? 3 : 10;
    if (type === "start" && flow.edges.some((e) => e.target === id))
      add("No step can lead back to Start.", id);
    if (type === "start" && data.trigger === "keyword" && !data.value.trim())
      add("Type the word that starts this chatbot.", id);
    if (["text", "ask", "buttons", "list"].includes(type) && !data.text.trim())
      add("Write the message.", id);
    if (["buttons", "list"].includes(type) && data.text.length > 1024)
      add("WhatsApp allows up to 1,024 characters with choices.", id);
    if (
      ["ask", "buttons", "list", "condition", "set_variable"].includes(type) &&
      !key.safeParse(data.variable).success
    )
      add(
        type === "condition"
          ? "Pick the answer to check."
          : "Give the answer a short name without spaces, such as city.",
        id,
      );
    if (
      ["apply_tag", "remove_tag"].includes(type) &&
      (!data.value.trim() || data.value.length > 40)
    )
      add("Type a tag of up to 40 characters.", id);
    if (["buttons", "list"].includes(type)) {
      const { options } = data;
      if (options.length < 1 || options.length > most)
        add(`Add 1 to ${most} choices.`, id);
      if (new Set(options.map((o) => o.id)).size !== options.length)
        add("Two choices have the same ID.", id);
      if (
        new Set(options.map((o) => o.title.toLowerCase())).size !==
        options.length
      )
        add("Give every choice a different name.", id);
      if (
        outgoing.length !== options.length ||
        options.some(
          (o) =>
            outgoing.filter((e) => e.sourceHandle === `option:${o.id}`)
              .length !== 1,
        )
      )
        add("Connect every choice to its next step.", id);
    } else if (type === "condition") {
      if (
        outgoing.length !== 2 ||
        !outgoing.some((e) => e.sourceHandle === "true") ||
        !outgoing.some((e) => e.sourceHandle === "false")
      )
        add("Connect both Yes and No to a next step.", id);
    } else if (["end", "handoff"].includes(type)) {
      if (outgoing.length) add("Nothing can follow this step.", id);
    } else if (outgoing.length !== 1 || outgoing.some((e) => e.sourceHandle))
      add("Connect this step to one next step.", id);
  }
  const visiting = new Set<string>(),
    visited = new Set<string>();
  function visit(id: string) {
    if (visiting.has(id)) {
      add("The steps go round in a circle.", id);
      return;
    }
    if (visited.has(id)) return;
    visiting.add(id);
    for (const edge of flow.edges.filter((e) => e.source === id))
      if (ids.has(edge.target)) visit(edge.target);
    visiting.delete(id);
    visited.add(id);
  }
  if (starts[0]) visit(starts[0].id);
  for (const { id } of flow.nodes)
    if (starts[0] && !visited.has(id))
      add("No step leads here. Connect it or delete it.", id);
  return problems;
}
/** The same as sentences that name the step. An empty list means the chatbot is ready. */
export function validateFlow(input: unknown): string[] {
  const { data } = flowSchema.safeParse(input);
  return [
    ...new Set(
      flowProblems(input).map(({ text, nodeId }) => {
        const node = data?.nodes.find((n) => n.id === nodeId);
        return node ? `${stepName(node)}: ${text}` : text;
      }),
    ),
  ];
}
/** The step that follows, or the one on the Yes or No side of a check. */
export const nextNode = (flow: Flow, id: string, branch?: boolean) =>
  flow.edges.find(
    (e) =>
      e.source === id &&
      (branch === undefined
        ? !e.sourceHandle
        : e.sourceHandle === String(branch)),
  )?.target;
export function condition(
  value: string | undefined,
  operator: FlowNode["data"]["operator"],
  expected: string,
) {
  switch (operator) {
    case "exists":
      return !!value;
    case "contains":
      return (value ?? "").toLowerCase().includes(expected.toLowerCase());
    case "gte":
      return (
        value !== undefined &&
        value.trim() !== "" &&
        expected.trim() !== "" &&
        Number.isFinite(Number(value)) &&
        Number.isFinite(Number(expected)) &&
        Number(value) >= Number(expected)
      );
    default:
      return (value ?? "").toLowerCase() === expected.toLowerCase();
  }
}
/**
 * What a check compares with. For a choice it keeps the ID, so renaming the choice cannot break
 * the check. The saved answer is the title, because that is what people read later.
 */
export function expectedValue(
  flow: Flow,
  { variable, value }: FlowNode["data"],
  variables: Record<string, string>,
) {
  const choice = flow.nodes
    .filter(
      (n) =>
        ["buttons", "list"].includes(n.type) && n.data.variable === variable,
    )
    .flatMap((n) => n.data.options)
    .find((o) => o.id === value);
  return choice?.title ?? interpolate(value, variables);
}
/** Sent when a customer's answer does not fit the question. */
export const answerHints = {
  text: "Please type your answer.",
  number: "Please send a number, for example 50.",
  email: "Please send a complete email address, for example name@example.com.",
};
/** Sent when a customer types something while buttons or a list wait for a choice. */
export const choiceHint = "Please choose one of the options above.";
export function validAnswer(kind: FlowNode["data"]["inputKind"], text: string) {
  const answer = text.trim();
  return kind === "email"
    ? z.string().email().max(254).safeParse(answer).success
    : kind === "number"
      ? answer !== "" && Number.isFinite(Number(answer)) && Number(answer) >= 0
      : answer.length > 0;
}
export function interpolate(text: string, variables: Record<string, string>) {
  return text
    .replace(/{{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*}}/g, (_match, key: string) =>
      Object.hasOwn(variables, key) ? variables[key]! : "",
    )
    .slice(0, 4096);
}
export function makeNode(
  id: string,
  type: NodeKind,
  x: number,
  y: number,
  data: Partial<FlowNode["data"]> = {},
): FlowNode {
  return {
    id,
    type,
    position: { x, y },
    data: {
      options: [],
      label: stepNames[type],
      text: "",
      variable: "",
      value: "",
      operator: "equals",
      inputKind: "text",
      trigger: "first",
      delaySeconds: 60,
      timeoutSeconds: 86400,
      ...data,
    },
  };
}
export const quotationFlow: Flow = {
  schemaVersion: 1,
  nodes: [
    makeNode("start", "start", 240, 0),
    makeNode("welcome", "text", 240, 200, {
      text: "Welcome! Let’s prepare your quotation.",
    }),
    makeNode("name", "ask", 240, 400, {
      text: "What is your name?",
      variable: "name",
    }),
    makeNode("requirement", "ask", 240, 600, {
      text: "What do you need?",
      variable: "requirement",
    }),
    makeNode("quantity", "ask", 240, 800, {
      text: "What quantity do you need?",
      variable: "quantity",
      inputKind: "number",
    }),
    makeNode("lead", "create_lead", 240, 1000),
    makeNode("tag", "apply_tag", 240, 1200, { value: "Quotation Lead" }),
    makeNode("confirm", "text", 240, 1400, {
      text: "Thanks {{name}}. Your request for {{quantity}} × {{requirement}} has been recorded.",
    }),
    makeNode("end", "end", 240, 1600),
  ],
  edges: [
    "start",
    "welcome",
    "name",
    "requirement",
    "quantity",
    "lead",
    "tag",
    "confirm",
  ].map((source, i) => ({
    id: `edge-${i}`,
    source,
    target: [
      "welcome",
      "name",
      "requirement",
      "quantity",
      "lead",
      "tag",
      "confirm",
      "end",
    ][i]!,
  })),
};

function linearTemplate(nodes: FlowNode[]): Flow {
  return {
    schemaVersion: 1,
    nodes,
    edges: nodes.slice(0, -1).map((node, i) => ({
      id: `edge-${i}`,
      source: node.id,
      target: nodes[i + 1]!.id,
    })),
  };
}
export interface FlowTemplate {
  id: string;
  name: string;
  /** What the chatbot does, in words a customer uses. */
  summary: string;
  flow: Flow;
}
export const flowTemplates: FlowTemplate[] = [
  {
    id: "welcome",
    name: "Welcome Bot",
    summary: "Greets every new customer at once.",
    flow: linearTemplate([
      makeNode("start", "start", 240, 0),
      makeNode("welcome", "text", 240, 200, {
        text: "Welcome! A teammate will help with your enquiry.",
      }),
      makeNode("end", "end", 240, 400),
    ]),
  },
  {
    id: "leads",
    name: "Lead Generation Bot",
    summary: "Asks for a name and email, then saves a lead.",
    flow: linearTemplate([
      makeNode("start", "start", 240, 0),
      makeNode("name", "ask", 240, 200, {
        text: "What is your name?",
        variable: "name",
      }),
      makeNode("email", "ask", 240, 400, {
        text: "What is your email address?",
        variable: "email",
        inputKind: "email",
      }),
      makeNode("lead", "create_lead", 240, 600),
      makeNode("thanks", "text", 240, 800, {
        text: "Thanks {{name}}. Your enquiry has been recorded.",
      }),
      makeNode("end", "end", 240, 1000),
    ]),
  },
  ...[
    ["product", "Product Enquiry Bot", "Which product interests you?"],
    ["service", "Service Enquiry Bot", "Which service do you need?"],
  ].map(([variable, name, text]) => ({
    id: variable!,
    name: name!,
    summary: `Asks which ${variable} the customer wants, then passes the chat to your team.`,
    flow: linearTemplate([
      makeNode("start", "start", 240, 0),
      makeNode("question", "ask", 240, 200, {
        text: text!,
        variable: variable!,
      }),
      makeNode("lead", "create_lead", 240, 400),
      makeNode("handoff", "handoff", 240, 600, {
        text: "Your enquiry is recorded. A teammate will share verified details.",
      }),
    ]),
  })),
  {
    id: "quotation",
    name: "Quotation Request Bot",
    summary: "Collects the item and quantity, then saves a lead.",
    flow: quotationFlow,
  },
  {
    id: "orders",
    name: "Order Status Bot",
    summary: "Asks for the order number, then passes the chat to your team.",
    flow: linearTemplate([
      makeNode("start", "start", 240, 0),
      makeNode("order", "ask", 240, 200, {
        text: "Please share your order number.",
        variable: "order_number",
      }),
      makeNode("handoff", "handoff", 240, 400, {
        text: "A teammate will check order {{order_number}} and confirm its status.",
      }),
    ]),
  },
  {
    id: "appointments",
    name: "Appointment Booking Bot",
    summary: "Notes the preferred date and time for you to confirm.",
    flow: linearTemplate([
      makeNode("start", "start", 240, 0),
      makeNode("date", "ask", 240, 200, {
        text: "What date and time would you prefer?",
        variable: "requested_time",
      }),
      makeNode("lead", "create_lead", 240, 400),
      makeNode("handoff", "handoff", 240, 600, {
        text: "Your appointment request is recorded. A teammate must confirm availability; it is not yet booked.",
      }),
    ]),
  },
  {
    id: "questions",
    name: "FAQ Bot",
    summary: "Notes the question, then passes the chat to your team.",
    flow: linearTemplate([
      makeNode("start", "start", 240, 0),
      makeNode("question", "ask", 240, 200, {
        text: "What would you like to know?",
        variable: "question",
      }),
      makeNode("handoff", "handoff", 240, 400, {
        text: "A teammate will answer using verified business information.",
      }),
    ]),
  },
  {
    id: "support",
    name: "Customer Support Bot",
    summary: "Notes the problem, then passes the chat to your team.",
    flow: linearTemplate([
      makeNode("start", "start", 240, 0),
      makeNode("issue", "ask", 240, 200, {
        text: "Please describe the issue.",
        variable: "issue",
      }),
      makeNode("handoff", "handoff", 240, 400, {
        text: "Your support request has been handed to the team.",
      }),
    ]),
  },
  {
    id: "handoff",
    name: "Human Agent Transfer Bot",
    summary: "Passes every chat to a person right away.",
    flow: linearTemplate([
      makeNode("start", "start", 240, 0),
      makeNode("handoff", "handoff", 240, 200, {
        text: "Connecting you with a teammate. Please wait for their reply.",
      }),
    ]),
  },
];
export const findTemplate = (id?: string) =>
  flowTemplates.find((template) => template.id === id);
