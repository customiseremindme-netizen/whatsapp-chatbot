import type { Edge, Node } from "@xyflow/react";
import {
  makeNode,
  type Flow,
  type FlowNode,
  type NodeKind,
} from "@portalflow/shared";
/** The chatbot as a drawing: where steps stand and how lines run between them. */
export type CanvasNode = Node<FlowNode["data"], NodeKind>;
/** A place where a step leads on. Choices and checks have several, other steps have one. */
export interface Exit {
  source: string;
  handle?: string | null;
}
export const exitKey = ({ source, handle }: Exit) =>
  `${source}|${handle ?? ""}`;
export const edgeExit = (edge: Edge): Exit => ({
  source: edge.source,
  handle: edge.sourceHandle,
});
export function exits({
  id,
  type,
  data,
}: Pick<CanvasNode, "id" | "type" | "data">): (Exit & { title?: string })[] {
  if (type === "end" || type === "handoff") return [];
  if (type === "condition")
    return [
      { source: id, handle: "true", title: "Yes" },
      { source: id, handle: "false", title: "No" },
    ];
  if (type === "buttons" || type === "list")
    return data.options.map((option) => ({
      source: id,
      handle: `option:${option.id}`,
      title: option.title,
    }));
  return [{ source: id }];
}
export const toFlow = (nodes: CanvasNode[], edges: Edge[]): Flow => ({
  schemaVersion: 1,
  nodes: nodes.map(({ id, type = "text", position, data }) => ({
    id,
    type,
    position,
    data,
  })),
  edges: edges.map(({ id, source, target, sourceHandle }) => ({
    id,
    source,
    target,
    ...(sourceHandle ? { sourceHandle } : {}),
  })),
});
export const newChoice = (title: string) => ({
  id: `opt_${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`,
  title,
});
/** Names under which earlier steps keep an answer, in the order customers meet them. */
export const answerNames = (nodes: CanvasNode[]) => [
  ...new Set(
    nodes
      .filter((n) =>
        ["ask", "buttons", "list", "set_variable"].includes(n.type ?? ""),
      )
      .map((n) => n.data.variable)
      .filter(Boolean),
  ),
];
/** The steps that a customer may have passed before reaching this one. */
export function earlier(nodes: CanvasNode[], edges: Edge[], id: string) {
  const found = new Set<string>();
  const visit = (target: string) => {
    for (const { source } of edges.filter((edge) => edge.target === target))
      if (!found.has(source)) {
        found.add(source);
        visit(source);
      }
  };
  visit(id);
  return nodes.filter((node) => found.has(node.id) && node.id !== id);
}
const gap = 64,
  usualHeight = 106;
const height = (node: CanvasNode) => node.measured?.height ?? usualHeight;
const joins = (edge: Edge, exit: Exit) =>
  exitKey(edgeExit(edge)) === exitKey(exit);
const line = (from: Exit, target: string): Edge => ({
  id: crypto.randomUUID(),
  source: from.source,
  target,
  ...(from.handle ? { sourceHandle: from.handle } : {}),
});
/** Where a new step belongs when nobody pointed at a place: after the open step, or at the end. */
export function usualExit(
  nodes: CanvasNode[],
  edges: Edge[],
  selected?: CanvasNode,
): Exit | null {
  const free = (list: Exit[]) =>
    list.find((exit) => !edges.some((edge) => joins(edge, exit)));
  const before = (id: string) => edges.find((edge) => edge.target === id);
  if (selected) {
    const own = exits(selected),
      into = before(selected.id);
    return free(own) ?? own[0] ?? (into ? edgeExit(into) : null);
  }
  const open = free(nodes.flatMap((node) => exits(node)));
  if (open) return open;
  const last = nodes.find((n) => n.type === "end" && before(n.id)),
    into = last && before(last.id);
  return into ? edgeExit(into) : null;
}
/** Adds a step at a place, connects it on both sides and moves the later steps down. */
export function insertStep(
  nodes: CanvasNode[],
  edges: Edge[],
  kind: NodeKind,
  at: Exit | null,
  position?: { x: number; y: number },
) {
  const names = answerNames(nodes);
  let variable = "answer";
  for (let n = 2; names.includes(variable); n++) variable = `answer_${n}`;
  const before = nodes.find((n) => n.id === at?.source),
    old = at ? edges.find((edge) => joins(edge, at)) : undefined,
    after = nodes.find((n) => n.id === old?.target);
  const siblings = before ? exits(before) : [],
    side = siblings.findIndex((exit) => at && exitKey(exit) === exitKey(at));
  const place = after
    ? after.position
    : before
      ? {
          x: before.position.x + (side - (siblings.length - 1) / 2) * 280,
          y: before.position.y + height(before) + gap,
        }
      : (position ?? {
          x: nodes[0]?.position.x ?? 0,
          y: Math.max(0, ...nodes.map((n) => n.position.y + height(n) + gap)),
        });
  const added: CanvasNode = makeNode(
    crypto.randomUUID(),
    kind,
    place.x,
    place.y,
    {
      variable: ["ask", "buttons", "list", "set_variable"].includes(kind)
        ? variable
        : kind === "condition"
          ? (names.at(-1) ?? "")
          : "",
      options: ["buttons", "list"].includes(kind)
        ? [newChoice("Yes"), newChoice("No")]
        : [],
      text:
        kind === "handoff" ? "Thank you. Our team will reply to you soon." : "",
    },
  );
  const moved = after
    ? nodes.map((n) =>
        n.id !== before?.id && n.position.y >= after.position.y
          ? {
              ...n,
              position: {
                x: n.position.x,
                y: n.position.y + usualHeight + gap,
              },
            }
          : n,
      )
    : nodes;
  const lines = edges.filter((edge) => edge !== old);
  if (at && before) lines.push(line(at, added.id));
  const onward = exits(added)[0];
  if (after && onward) lines.push(line(onward, after.id));
  return {
    nodes: [
      ...moved.map((n) => ({ ...n, selected: false })),
      { ...added, selected: true },
    ],
    edges: lines,
    added: added.id,
  };
}
/** Takes steps out and joins what stood before and after them. The start stays. */
export function removeSteps(
  nodes: CanvasNode[],
  edges: Edge[],
  gone: string[],
) {
  const starts = nodes.filter((n) => n.type === "start").length;
  for (const id of gone) {
    const node = nodes.find((n) => n.id === id);
    if (!node || (node.type === "start" && starts === 1)) continue;
    const next = edges.filter((edge) => edge.source === id),
      target = next.length === 1 && !next[0]!.sourceHandle && next[0]!.target;
    edges = edges
      .filter((edge) => edge.source !== id && (target || edge.target !== id))
      .map((edge) =>
        edge.target === id && target ? { ...edge, target } : edge,
      );
    nodes = nodes.filter((n) => n.id !== id);
  }
  return { nodes, edges };
}
/** Puts every step below the steps that lead to it, side by side where the chat splits. */
export function tidy(nodes: CanvasNode[], edges: Edge[]): CanvasNode[] {
  const depth = new Map(nodes.map((n) => [n.id, n.type === "start" ? 0 : -1]));
  for (let round = 0; round < nodes.length; round++) {
    let moved = false;
    for (const { source, target } of edges) {
      const from = depth.get(source) ?? -1;
      if (from >= 0 && from < nodes.length && depth.get(target)! <= from) {
        depth.set(target, from + 1);
        moved = true;
      }
    }
    if (!moved) break;
  }
  const deepest = Math.max(0, ...depth.values());
  const x = new Map<string, number>(),
    y = new Map<string, number>();
  let top = 0;
  for (let row = 0; row <= deepest + 1; row++) {
    // Steps that nothing leads to stand together at the bottom.
    const members = nodes.filter(
      (n) => depth.get(n.id) === (row > deepest ? -1 : row),
    );
    const wish = (node: CanvasNode) => {
      const wishes = edges
        .filter((edge) => edge.target === node.id && x.has(edge.source))
        .map((edge) => {
          const parent = nodes.find((n) => n.id === edge.source)!,
            all = exits(parent);
          return (
            x.get(edge.source)! +
            (all.findIndex((exit) => joins(edge, exit)) -
              (all.length - 1) / 2) *
              280
          );
        });
      return wishes.length
        ? wishes.reduce((sum, value) => sum + value) / wishes.length
        : 0;
    };
    const wished = members
      .map((node) => ({ node, x: wish(node) }))
      .sort((a, b) => a.x - b.x);
    wished.forEach((item, index) => {
      const left = wished[index - 1];
      if (left) item.x = Math.max(item.x, left.x + 280);
      x.set(item.node.id, item.x);
      y.set(item.node.id, top);
    });
    if (members.length) top += Math.max(...members.map(height)) + gap;
  }
  return nodes.map((n) => ({
    ...n,
    position: { x: x.get(n.id) ?? 0, y: y.get(n.id) ?? 0 },
  }));
}
/** "1 hour", "3 days": the largest unit that fits exactly. */
export const units = [
  ["day", 86400],
  ["hour", 3600],
  ["minute", 60],
  ["second", 1],
] as const;
export function duration(seconds: number) {
  const [unit, size] = units.find(([, size]) => seconds % size === 0)!,
    amount = seconds / size;
  return `${amount} ${unit}${amount === 1 ? "" : "s"}`;
}
