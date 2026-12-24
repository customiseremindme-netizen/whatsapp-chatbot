"use client";
import { createContext, memo, useContext } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  Handle,
  Position,
  type EdgeProps,
  type NodeProps,
} from "@xyflow/react";
import {
  Clock,
  CircleStop,
  Eraser,
  Flag,
  Headset,
  List,
  MessageCircleQuestion,
  MessageSquareText,
  PencilLine,
  Plus,
  RectangleEllipsis,
  Split,
  Tag,
  Target,
  TriangleAlert,
  X,
  type LucideIcon,
} from "lucide-react";
import { stepName, type FlowNode, type NodeKind } from "@portalflow/shared";
import { cn } from "@portalflow/ui";
import {
  duration,
  exitKey,
  exits,
  type CanvasNode,
  type Exit,
} from "../../lib/flow-canvas";
const talk = "bg-tint text-link",
  use = "bg-good-soft text-good",
  finish = "bg-sunken text-muted";
const looks: Record<
  NodeKind,
  { icon: LucideIcon; about: string; colour: string }
> = {
  start: {
    icon: Flag,
    about: "Decides which message starts the chatbot.",
    colour: "bg-brand text-on-brand",
  },
  text: {
    icon: MessageSquareText,
    about: "Says something and goes on.",
    colour: talk,
  },
  ask: {
    icon: MessageCircleQuestion,
    about: "Waits until the customer types an answer.",
    colour: talk,
  },
  buttons: {
    icon: RectangleEllipsis,
    about: "Up to 3 choices to tap.",
    colour: talk,
  },
  list: { icon: List, about: "Up to 10 choices in a menu.", colour: talk },
  delay: {
    icon: Clock,
    about: "Goes on after some minutes or hours.",
    colour: talk,
  },
  create_lead: {
    icon: Target,
    about: "Puts the answers in Leads.",
    colour: use,
  },
  condition: {
    icon: Split,
    about: "Goes one of two ways, depending on an answer.",
    colour: use,
  },
  apply_tag: {
    icon: Tag,
    about: "Marks the contact, for example Wholesale.",
    colour: use,
  },
  remove_tag: {
    icon: Eraser,
    about: "Takes a tag off the contact.",
    colour: use,
  },
  set_variable: {
    icon: PencilLine,
    about: "Keeps a word for later messages.",
    colour: use,
  },
  handoff: {
    icon: Headset,
    about: "The chatbot stops and a person replies.",
    colour: finish,
  },
  end: { icon: CircleStop, about: "The chatbot is done.", colour: finish },
};
export const aboutStep = (kind: NodeKind) => looks[kind].about;
/** The steps a person can add, in the order they are usually needed. */
export const palette: [title: string, kinds: NodeKind[]][] = [
  ["Talk to the customer", ["text", "ask", "buttons", "list", "delay"]],
  [
    "Use the answers",
    ["create_lead", "condition", "apply_tag", "remove_tag", "set_variable"],
  ],
  ["Finish", ["handoff", "end"]],
];
export function StepIcon({ kind }: { kind: NodeKind }) {
  const { icon: Icon, colour } = looks[kind];
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-8 shrink-0 place-content-center rounded-lg",
        colour,
      )}
    >
      <Icon size={16} />
    </span>
  );
}
export const checks = {
  equals: "is exactly",
  contains: "contains",
  gte: "is at least",
  exists: "was given",
} as const;
/** "[name]" reads better on a small card than "{{name}}". */
const readable = (text: string) => text.replace(/{{\s*(\w+)\s*}}/g, "[$1]");
function summary(
  kind: NodeKind,
  data: FlowNode["data"],
  choiceTitle: (variable: string, id: string) => string | undefined,
) {
  switch (kind) {
    case "start":
      return data.trigger === "keyword"
        ? `When a customer sends “${data.value || "…"}”`
        : "When a customer writes for the first time";
    case "delay":
      return `Goes on after ${duration(data.delaySeconds)}`;
    case "condition":
      return `${data.variable || "…"} ${checks[data.operator]} ${data.operator === "exists" ? "" : choiceTitle(data.variable, data.value) || data.value || "…"}`;
    case "set_variable":
      return `${data.variable || "…"} = ${readable(data.value)}`;
    case "apply_tag":
    case "remove_tag":
      return data.value;
    case "create_lead":
    case "end":
      return looks[kind].about;
    default:
      return readable(data.text);
  }
}
/** What the cards and lines need to know about the whole chatbot. */
export const CanvasContext = createContext<{
  editable: boolean;
  problems: Map<string, string>;
  /** Exits that already lead somewhere. */
  taken: Set<string>;
  /** The exit where the next step will go. */
  target: string;
  /** The step that the running test has reached. */
  testing: string;
  onPick: (exit: Exit) => void;
  onCut: (edge: string) => void;
  choiceTitle: (variable: string, id: string) => string | undefined;
}>({
  editable: false,
  problems: new Map(),
  taken: new Set(),
  target: "",
  testing: "",
  onPick: () => {},
  onCut: () => {},
  choiceTitle: () => undefined,
});
const dot =
  "nodrag nopan relative grid size-7 cursor-pointer place-content-center rounded-full border shadow-sm transition-colors before:absolute before:-inset-2 before:rounded-full";
function AddHere({
  exit,
  title,
  className,
}: {
  exit: Exit;
  title?: string;
  className?: string;
}) {
  const { onPick, target } = useContext(CanvasContext),
    chosen = target === exitKey(exit);
  return (
    <button
      type="button"
      aria-label={title ? `Add a step after “${title}”` : "Add a step here"}
      aria-pressed={chosen}
      data-exit={exitKey(exit)}
      className={cn(
        dot,
        chosen
          ? "border-accent-strong bg-accent text-on-accent"
          : "border-line bg-surface text-muted hover:border-link hover:text-link",
        className,
      )}
      onClick={(event) => {
        event.stopPropagation();
        onPick(exit);
      }}
    >
      <Plus aria-hidden size={15} />
    </button>
  );
}
export const StepCard = memo(function StepCard({
  id,
  data,
  type = "text",
  selected,
}: NodeProps<CanvasNode>) {
  const { problems, taken, testing, editable, choiceTitle } =
    useContext(CanvasContext);
  const problem = problems.get(id),
    text = summary(type, data, choiceTitle),
    outs = exits({ id, type, data }),
    choices = type === "buttons" || type === "list";
  return (
    <div
      className={cn(
        "w-60 cursor-pointer rounded-2xl border-2 bg-surface p-3.5 text-left shadow-sm transition-[border-color,box-shadow] duration-200",
        testing === id
          ? "border-accent-strong shadow-lg ring-4 ring-accent/50"
          : selected
            ? "border-link shadow-lg"
            : problem
              ? "border-bad/60"
              : "border-line hover:border-link/60",
      )}
    >
      {type !== "start" && <Handle type="target" position={Position.Top} />}
      <div className="flex items-center gap-2.5">
        <StepIcon kind={type} />
        <span className="min-w-0 flex-1 truncate text-sm font-bold">
          {stepName({ type, data })}
        </span>
        {problem && (
          <span title={problem} className="text-bad">
            <TriangleAlert aria-label={problem} size={17} />
          </span>
        )}
      </div>
      {text && (
        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted">
          {text}
        </p>
      )}
      {choices && (
        <ul className="mt-2.5 space-y-1.5">
          {outs.map((exit) => (
            <li
              key={exit.handle}
              className="relative rounded-lg bg-sunken px-2.5 py-1.5 text-xs font-semibold"
            >
              {exit.title}
              <Handle
                type="source"
                position={Position.Right}
                id={exit.handle!}
                style={{ right: -16 }}
              />
              {editable && !taken.has(exitKey(exit)) && (
                <AddHere
                  exit={exit}
                  title={exit.title}
                  className="!absolute -right-14 top-1/2 -translate-y-1/2"
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {!choices &&
        outs.map((exit, index) => {
          const left = outs.length === 1 ? "50%" : index === 0 ? "25%" : "75%";
          return (
            <div key={exit.handle ?? ""}>
              {exit.title && (
                <span
                  style={{ left }}
                  className={cn(
                    "absolute -bottom-2.5 -translate-x-1/2 rounded-full px-2 text-xs font-bold",
                    index === 0
                      ? "bg-good text-surface"
                      : "bg-muted text-surface",
                  )}
                >
                  {exit.title}
                </span>
              )}
              <Handle
                type="source"
                position={Position.Bottom}
                id={exit.handle ?? undefined}
                style={{ left, ...(exit.title ? { bottom: -14 } : {}) }}
              />
              {editable && !taken.has(exitKey(exit)) && (
                <span
                  style={{ left }}
                  className="absolute top-full z-10 mt-5 -translate-x-1/2"
                >
                  <AddHere exit={exit} title={exit.title} />
                </span>
              )}
            </div>
          );
        })}
    </div>
  );
});
/** A line between two steps, with a + to put another step in between. */
export function Line({
  id,
  source,
  sourceHandleId,
  selected,
  sourceX,
  sourceY,
  sourcePosition,
  targetX,
  targetY,
  targetPosition,
}: EdgeProps) {
  const { editable, onCut } = useContext(CanvasContext);
  const [path, x, y] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 18,
  });
  return (
    <>
      <BaseEdge id={id} path={path} interactionWidth={28} />
      {editable && (
        <EdgeLabelRenderer>
          <div
            className="pointer-events-auto absolute flex gap-1.5"
            style={{
              transform: `translate(-50%, -50%) translate(${x}px, ${y}px)`,
            }}
          >
            <AddHere exit={{ source, handle: sourceHandleId }} />
            {selected && (
              <button
                type="button"
                aria-label="Remove this connection"
                className={cn(
                  dot,
                  "enter border-bad bg-surface text-bad hover:bg-bad-soft",
                )}
                onClick={() => onCut(id)}
              >
                <X aria-hidden size={15} />
              </button>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
