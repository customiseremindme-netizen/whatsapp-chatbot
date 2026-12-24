import {
  answerHints,
  findTemplate,
  flowTemplates,
  interpolate,
} from "@portalflow/shared";
/**
 * The demo on the website runs the real ready-made chatbots, so visitors see exactly the
 * words that a new customer would get after signing up.
 */
export type DemoStep =
  | { kind: "say"; text: string }
  | {
      kind: "ask";
      text: string;
      field: string;
      label: string;
      input: string;
      /** Sent when the answer does not fit the question. */
      again: string;
      replies: string[];
    }
  | { kind: "lead" }
  | { kind: "handoff"; text: string };
export interface DemoScript {
  id: string;
  tab: string;
  opener: string;
  steps: DemoStep[];
}
const samples: Record<
  string,
  { tab: string; opener: string; replies: Record<string, string[]> }
> = {
  quotation: {
    tab: "Quotation",
    opener: "Hi, can I get a price?",
    replies: {
      name: ["Ananya", "Rahul"],
      requirement: ["Cotton tote bags", "Office chairs"],
      quantity: ["50", "200"],
    },
  },
  appointments: {
    tab: "Appointment",
    opener: "Hello, I want to book a visit",
    replies: { requested_time: ["Tomorrow at 11 am", "Saturday evening"] },
  },
  orders: {
    tab: "Order status",
    opener: "Where is my order?",
    replies: { order_number: ["LS-2041", "LS-1987"] },
  },
  leads: {
    tab: "New lead",
    opener: "Hi, I saw your shop online",
    replies: {
      name: ["Farida", "Karthik"],
      email: ["farida@example.com", "karthik@example.com"],
    },
  },
};
const labels: Record<string, string> = {
  requirement: "Needs",
  requested_time: "Preferred time",
};
const words = (field: string) =>
  labels[field] ??
  field.replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase());
export const demoScripts: DemoScript[] = Object.entries(samples).map(
  ([id, { tab, opener, replies }]) => ({
    id,
    tab,
    opener,
    steps: findTemplate(id)!.flow.nodes.flatMap(({ type, data }): DemoStep[] =>
      type === "text"
        ? [{ kind: "say", text: data.text }]
        : type === "ask"
          ? [
              {
                kind: "ask",
                text: data.text,
                field: data.variable,
                label: words(data.variable),
                input: data.inputKind,
                again: answerHints[data.inputKind],
                replies: replies[data.variable] ?? [],
              },
            ]
          : type === "create_lead"
            ? [{ kind: "lead" }]
            : type === "handoff"
              ? [{ kind: "handoff", text: data.text }]
              : [],
    ),
  }),
);
export const templateChoices = flowTemplates.map(({ id, name, summary }) => ({
  id,
  name: name.replace(/ Bot$/, ""),
  summary,
}));
/** How many messages one enquiry uses with the quotation chatbot. */
export const messagesPerEnquiry = demoScripts[0]!.steps.filter(
  (step) => step.kind === "say" || step.kind === "ask",
).length;
/** The first lines of a ready-made chatbot, with sample answers, for the sign-up page. */
export function previewOf(id?: string) {
  const template = findTemplate(id);
  if (!template) return null;
  const answers = samples[template.id]?.replies ?? {},
    values: Record<string, string> = {},
    lines: { from: "customer" | "chatbot"; text: string }[] = [
      {
        from: "customer",
        text: samples[template.id]?.opener ?? "Hi, are you open today?",
      },
    ];
  for (const { type, data } of template.flow.nodes) {
    if (!data.text) continue;
    lines.push({ from: "chatbot", text: interpolate(data.text, values) });
    const answer = type === "ask" && answers[data.variable]?.[0];
    if (type === "ask" && !answer) break;
    if (answer) {
      values[data.variable] = answer;
      lines.push({ from: "customer", text: answer });
    }
  }
  return {
    id: template.id,
    name: template.name.replace(/Bot$/, "chatbot"),
    lines: lines.slice(0, 6),
  };
}
