import { describe, expect, it } from "vitest";
import {
  brandColours,
  colourPairs,
  contrast,
} from "../../apps/web/src/lib/colour";
import { correctedEmail } from "../../apps/web/src/lib/email";
import {
  answerNames,
  duration,
  earlier,
  insertStep,
  removeSteps,
  tidy,
  toFlow,
  usualExit,
} from "../../apps/web/src/lib/flow-canvas";
import { fullNumber } from "../../apps/web/src/lib/format";
import {
  findTemplate,
  flowProblems,
  flowTemplates,
  makeNode,
} from "../../packages/shared/src";
describe("colours", () => {
  it.each<[string, string]>([
    ...colourPairs.map((p): [string, string] => [
      p.primaryColor,
      p.accentColor,
    ]),
    // Colours that a person could pick by accident, too light or too similar.
    ["#FFFFFF", "#FFFFFF"],
    ["#000000", "#000000"],
    ["#FACC15", "#FDE68A"],
    ["#808080", "#7F7F7F"],
  ])("keeps every text readable with %s and %s", (brand, accent) => {
    const colours = brandColours(brand, accent);
    for (const [text, background] of [
      [colours["--on-brand"], brand],
      [colours["--on-accent"], accent],
      [colours["--accent-on-brand"], brand],
      [colours["--link-light"], "#ffffff"],
      [colours["--link-dark"], "#14151c"],
    ])
      expect(contrast(text!, background!)).toBeGreaterThanOrEqual(4.5);
  });
});
describe("typing help", () => {
  it("offers the right address for common slips and leaves good ones alone", () => {
    expect(correctedEmail(" Meera@GMIAL.com ")).toBe("meera@gmail.com");
    expect(correctedEmail("meera@yahoo.con.in")).toBe("meera@yahoo.co.in");
    for (const good of ["meera@gmail.com", "meera@shop.in", "meera@", "meera"])
      expect(correctedEmail(good)).toBeNull();
  });
  it("completes Indian numbers and keeps foreign ones", () => {
    for (const typed of [
      "98765 43210",
      "098765-43210",
      "919876543210",
      "+91 98765 43210",
      "0091 98765 43210",
    ])
      expect(fullNumber(typed)).toBe("+919876543210");
    expect(fullNumber("+65 9123 4567")).toBe("+6591234567");
    // Not enough digits: the server explains the mistake.
    expect(fullNumber("98765")).toBe("98765");
  });
  it("says a waiting time in the largest unit that fits", () => {
    expect([1, 90, 120, 3600, 86400, 259200].map(duration)).toEqual([
      "1 second",
      "90 seconds",
      "2 minutes",
      "1 hour",
      "1 day",
      "3 days",
    ]);
  });
});
describe("drawing a chatbot", () => {
  const leads = findTemplate("leads")!.flow;
  it("puts a new step between two others without breaking the chat", () => {
    const { nodes, edges, added } = insertStep(
      leads.nodes,
      leads.edges,
      "ask",
      { source: "name" },
    );
    const step = nodes.find((n) => n.id === added)!;
    expect(edges.find((e) => e.source === "name")!.target).toBe(added);
    expect(edges.find((e) => e.source === added)!.target).toBe("email");
    // It gets its own name, so it cannot overwrite an earlier answer.
    expect(step.data.variable).toBe("answer");
    step.data.text = "Which city?";
    expect(flowProblems(toFlow(nodes, edges))).toEqual([]);
    const later = insertStep(nodes, edges, "ask", { source: added });
    expect(later.nodes.find((n) => n.id === later.added)!.data.variable).toBe(
      "answer_2",
    );
  });
  it("offers only the answers that a customer has already given", () => {
    const names = (id: string) =>
      answerNames(earlier(leads.nodes, leads.edges, id));
    expect(names("name")).toEqual([]);
    expect(names("email")).toEqual(["name"]);
    expect(names("thanks")).toEqual(["name", "email"]);
  });
  it("joins the neighbours of a deleted step and never deletes the start", () => {
    const { nodes, edges } = removeSteps(leads.nodes, leads.edges, [
      "start",
      "email",
      "lead",
    ]);
    expect(nodes.map((n) => n.id)).toEqual(["start", "name", "thanks", "end"]);
    expect(flowProblems(toFlow(nodes, edges))).toEqual([]);
  });
  it("leaves a choice open for the next step and finds it by itself", () => {
    const { nodes, edges, added } = insertStep(
      leads.nodes,
      leads.edges,
      "buttons",
      { source: "email" },
    );
    const menu = nodes.find((n) => n.id === added)!,
      [yes, no] = menu.data.options;
    // "Yes" goes on as before. "No" waits for a step.
    expect(edges.filter((e) => e.source === added)).toMatchObject([
      { sourceHandle: `option:${yes!.id}`, target: "lead" },
    ]);
    expect(usualExit(nodes, edges, menu)).toMatchObject({
      source: added,
      handle: `option:${no!.id}`,
    });
  });
  it("puts every step below the ones before it, and no two in one place", () => {
    const base = structuredClone(leads);
    base.nodes.push(makeNode("loose", "text", 0, 0));
    const split = insertStep(base.nodes, base.edges, "condition", {
      source: "name",
    });
    const nodes = tidy(split.nodes, split.edges),
      at = new Map(nodes.map((n) => [n.id, n.position]));
    for (const { source, target } of split.edges)
      expect(at.get(target)!.y).toBeGreaterThan(at.get(source)!.y);
    expect(
      new Set(nodes.map(({ position: { x, y } }) => `${x},${y}`)).size,
    ).toBe(nodes.length);
  });
  it.each(flowTemplates.map(({ id, flow }) => [id, flow] as const))(
    "opens and saves the ready chatbot %s without changing it",
    (_, flow) => {
      expect(toFlow(flow.nodes, flow.edges)).toEqual(flow);
    },
  );
});
