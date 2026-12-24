import { describe, it, expect } from "vitest";
import {
  flowTemplates,
  quotationFlow,
  validateFlow,
  condition,
  interpolate,
  makeNode,
  Flow,
  flowSchema,
  flowProblems,
  rehearse,
  answerHints,
  choiceHint,
} from "../../packages/shared/src";
describe("flow contract", () => {
  it.each(flowTemplates)("validates the $name template", ({ flow }) =>
    expect(validateFlow(flow)).toEqual([]),
  );
  it("rejects cycles, missing branches and unreachable nodes", () => {
    const flow: Flow = structuredClone(quotationFlow);
    flow.edges.push({ id: "cycle", source: "confirm", target: "name" });
    expect(validateFlow(flow).join(" ")).toContain("go round in a circle");
    flow.nodes.push(makeNode("orphan", "end", 0, 0));
    expect(validateFlow(flow).join(" ")).toContain("No step leads here");
    const branch: Flow = {
      schemaVersion: 1,
      nodes: [
        makeNode("start", "start", 0, 0),
        makeNode("branch", "condition", 0, 100, { variable: "quantity" }),
        makeNode("end", "end", 0, 200),
      ],
      edges: [
        { id: "one", source: "start", target: "branch" },
        { id: "two", source: "branch", target: "end", sourceHandle: "true" },
      ],
    };
    expect(validateFlow(branch).join(" ")).toContain("Connect both Yes and No");
  });
  it("evaluates conditions without executing user code", () => {
    expect(condition("12", "gte", "10")).toBe(true);
    expect(condition("NaN", "gte", "10")).toBe(false);
    expect(condition("", "gte", "0")).toBe(false);
    expect(condition("Hello", "contains", "ELL")).toBe(true);
    expect(condition(undefined, "exists", "")).toBe(false);
    expect(condition("constructor", "equals", "constructor")).toBe(true);
  });
  it("substitutes variables as plain text and ignores inherited properties", () => {
    expect(interpolate("Hi {{name}}. {{missing}}", { name: "Priya" })).toBe(
      "Hi Priya. ",
    );
    expect(interpolate("{{constructor}}", {})).toBe("");
    expect(interpolate("{{name}}", { name: "<script>alert(1)</script>" })).toBe(
      "<script>alert(1)</script>",
    );
  });
});

it("preserves old graph defaults and rejects invalid timer durations", () => {
  const legacy = {
    ...quotationFlow,
    nodes: quotationFlow.nodes.map((node) => {
      const data: Partial<typeof node.data> = { ...node.data };
      delete data.delaySeconds;
      delete data.timeoutSeconds;
      return { ...node, data };
    }),
  };
  const parsed = flowSchema.parse(legacy);
  expect(parsed.nodes[0]!.data.timeoutSeconds).toBe(86400);
  expect(parsed.nodes[0]!.data.delaySeconds).toBe(60);
  for (const duration of [0, -1, 604801, 1.5]) {
    legacy.nodes[0]!.data.delaySeconds = duration;
    expect(flowSchema.safeParse(legacy).success).toBe(false);
  }
});

it("requires one distinct branch per menu option and limits reply buttons", () => {
  const menu = makeNode("menu", "buttons", 0, 100, {
    text: "Choose",
    variable: "choice",
    options: [
      { id: "yes", title: "Yes" },
      { id: "no", title: "No" },
    ],
  });
  const flow: Flow = {
    schemaVersion: 1,
    nodes: [
      makeNode("start", "start", 0, 0),
      menu,
      makeNode("end", "end", 0, 200),
    ],
    edges: [
      { id: "1", source: "start", target: "menu" },
      { id: "2", source: "menu", target: "end", sourceHandle: "option:yes" },
      { id: "3", source: "menu", target: "end", sourceHandle: "option:no" },
    ],
  };
  expect(validateFlow(flow)).toEqual([]);
  flow.edges.pop();
  expect(validateFlow(flow).join(" ")).toContain("Connect every choice");
  menu.data.options.push(
    { id: "yes", title: "Again" },
    { id: "more", title: "More" },
  );
  expect(validateFlow(flow).join(" ")).toContain(
    "Two choices have the same ID",
  );
  expect(validateFlow(flow).join(" ")).toContain("Add 1 to 3 choices");
});

it("names the step behind each problem in words an owner understands", () => {
  const flow: Flow = structuredClone(quotationFlow);
  const need = flow.nodes.find((n) => n.id === "requirement")!;
  need.data.text = " ";
  need.data.variable = "what do you need";
  expect(flowProblems(flow)).toEqual([
    { nodeId: "requirement", text: "Write the message." },
    {
      nodeId: "requirement",
      text: "Give the answer a short name without spaces, such as city.",
    },
  ]);
  expect(validateFlow(flow)[0]).toBe("Ask a question: Write the message.");
  expect(flowProblems({ nodes: "none" })[0]?.text).toBeTruthy();
  expect(validateFlow(null)).toHaveLength(1);
});

describe("rehearsal of a draft", () => {
  it("plays the quotation chatbot to its end and repeats a question after a wrong answer", () => {
    let play = rehearse(quotationFlow, null, { text: "Hi" });
    expect(play.state).toBe("WAITING");
    play = rehearse(quotationFlow, play, { text: "Meera" });
    play = rehearse(quotationFlow, play, { text: "Cartons" });
    const before = structuredClone(play);
    play = rehearse(quotationFlow, play, { text: "many" });
    expect(play.lines.at(-1)?.text).toBe(answerHints.number);
    expect(play.at).toBe(before.at);
    play = rehearse(quotationFlow, play, { text: "50" });
    expect(play).toMatchObject({ state: "COMPLETED", leadSaved: true });
    expect(Object.values(play.values)).toEqual(
      expect.arrayContaining(["Meera", "Cartons", "50"]),
    );
    // The earlier state is untouched, so a step back in the test stays possible.
    expect(before.lines).toHaveLength(play.lines.length - 4);
    expect(rehearse(quotationFlow, play, { text: "Hello?" })).toEqual({
      ...play,
      lines: [...play.lines, { from: "customer", text: "Hello?" }],
    });
  });
  it("follows choices, waiting times and checks, and stops where nothing is connected", () => {
    const flow: Flow = {
      schemaVersion: 1,
      nodes: [
        makeNode("start", "start", 0, 0),
        makeNode("menu", "buttons", 0, 0, {
          text: "Pick",
          variable: "route",
          options: [
            { id: "buy", title: "Buy" },
            { id: "help", title: "Help" },
          ],
        }),
        makeNode("wait", "delay", 0, 0),
        makeNode("check", "condition", 0, 0, {
          variable: "route",
          value: "buy",
        }),
        makeNode("yes", "text", 0, 0, { text: "You chose {{route}}" }),
        makeNode("team", "handoff", 0, 0, { text: "" }),
      ],
      edges: [
        { id: "1", source: "start", target: "menu" },
        {
          id: "2",
          source: "menu",
          target: "wait",
          sourceHandle: "option:buy",
        },
        {
          id: "3",
          source: "menu",
          target: "team",
          sourceHandle: "option:help",
        },
        { id: "4", source: "wait", target: "check" },
        { id: "5", source: "check", target: "yes", sourceHandle: "true" },
        { id: "6", source: "check", target: "team", sourceHandle: "false" },
      ],
    };
    const menu = rehearse(flow, null, { text: "Hi" });
    expect(menu.lines.at(-1)?.options).toHaveLength(2);
    expect(rehearse(flow, menu, { text: "Buy" }).lines.at(-1)?.text).toBe(
      choiceHint,
    );
    const help = rehearse(flow, menu, { text: "Help", optionId: "help" });
    expect(help.state).toBe("HANDOFF");
    expect(help.lines.at(-1)?.text).toBe("A teammate will help you shortly.");
    const wait = rehearse(flow, menu, { text: "Buy", optionId: "buy" });
    expect(wait.state).toBe("SLEEPING");
    expect(rehearse(flow, wait, { text: "Hello?" }).state).toBe("SLEEPING");
    const end = rehearse(flow, wait, "continue");
    expect(end.lines.at(-1)?.text).toBe("You chose Buy");
    // The last step leads nowhere, and that is the step to open.
    expect(end).toMatchObject({ state: "FAILED", at: "yes" });
  });
});
