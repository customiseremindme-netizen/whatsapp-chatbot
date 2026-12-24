"use client";
import { useEffect, useReducer, useRef, useState } from "react";
import Link from "next/link";
import { RotateCcw, SendHorizontal } from "lucide-react";
import { Button, cn } from "@portalflow/ui";
import type { DemoScript, DemoStep } from "../lib/demo";
import { Bubble, Typing } from "./chat";
type Ask = Extract<DemoStep, { kind: "ask" }>;
interface State {
  script: DemoScript;
  lines: { from: "customer" | "chatbot"; text: string }[];
  /** The step that comes next. While waiting, it is the question to answer. */
  at: number;
  waiting: boolean;
  values: Record<string, string>;
  saved: boolean;
  handedOver: boolean;
}
type Action =
  | { type: "start"; script: DemoScript }
  | { type: "next" }
  | { type: "answer"; text: string };
const begin = (script: DemoScript): State => ({
  script,
  lines: [{ from: "customer", text: script.opener }],
  at: 0,
  waiting: false,
  values: {},
  saved: false,
  handedOver: false,
});
const valid = (ask: Ask, text: string) =>
  ask.input === "number"
    ? /^\d+(\.\d+)?$/.test(text)
    : ask.input === "email"
      ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)
      : !!text;
function reducer(state: State, action: Action): State {
  if (action.type === "start") return begin(action.script);
  const step = state.script.steps[state.at];
  if (!step) return state;
  const say = (text: string) => [
    ...state.lines,
    {
      from: "chatbot" as const,
      text: text.replace(
        /\{\{(\w+)\}\}/g,
        (_, name: string) => state.values[name] ?? "",
      ),
    },
  ];
  if (action.type === "next") {
    if (state.waiting) return state;
    if (step.kind === "ask")
      return { ...state, lines: say(step.text), waiting: true };
    return {
      ...state,
      at: state.at + 1,
      lines: "text" in step ? say(step.text) : state.lines,
      saved: state.saved || step.kind === "lead",
      handedOver: state.handedOver || step.kind === "handoff",
    };
  }
  if (step.kind !== "ask") return state;
  const lines = [
    ...state.lines,
    { from: "customer" as const, text: action.text },
  ];
  if (!valid(step, action.text))
    return {
      ...state,
      lines: [...lines, { from: "chatbot", text: step.again }],
    };
  return {
    ...state,
    lines,
    at: state.at + 1,
    waiting: false,
    values: { ...state.values, [step.field]: action.text },
  };
}
/** The page arrives with the first question already asked, so there is something to answer. */
function opening(script: DemoScript) {
  let state = begin(script);
  while (!state.waiting && state.at < script.steps.length)
    state = reducer(state, { type: "next" });
  return state;
}
export function Demo({ scripts }: { scripts: DemoScript[] }) {
  const [state, dispatch] = useReducer(reducer, scripts[0]!, opening);
  const [typed, setTyped] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const { script, lines, at, waiting, values, saved, handedOver } = state;
  const step = script.steps[at],
    finished = !step,
    ask = waiting && step?.kind === "ask" ? step : null;
  useEffect(() => {
    if (waiting || !step) return;
    const timer = setTimeout(
      () => dispatch({ type: "next" }),
      step.kind === "lead" ? 350 : 850,
    );
    return () => clearTimeout(timer);
  }, [waiting, step, lines.length]);
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [lines.length, waiting]);
  const answer = (text: string) => {
    if (!text.trim() || !ask) return;
    dispatch({ type: "answer", text: text.trim() });
    setTyped("");
  };
  return (
    <div>
      <div
        role="group"
        aria-label="Kind of chatbot"
        className="scrollbar-none -mx-5 mb-4 flex gap-2 overflow-x-auto px-5 sm:mx-0 sm:px-0"
      >
        {scripts.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={option.id === script.id}
            onClick={() => dispatch({ type: "start", script: option })}
            className={cn(
              "min-h-11 shrink-0 cursor-pointer whitespace-nowrap rounded-xl px-4 text-sm font-semibold transition-colors",
              option.id === script.id
                ? "bg-on-brand text-brand"
                : "bg-on-brand/10 hover:bg-on-brand/20",
            )}
          >
            {option.tab}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_15rem] sm:gap-0">
        <div className="relative z-10 flex h-[27rem] flex-col overflow-hidden rounded-2xl bg-surface text-ink shadow-2xl shadow-black/25">
          <div className="flex items-center gap-3 border-b border-line px-4 py-3">
            <span
              aria-hidden
              className="grid size-9 shrink-0 place-content-center rounded-full bg-brand font-display text-sm font-extrabold text-on-brand"
            >
              <BusinessInitial />
            </span>
            <div className="min-w-0 flex-1">
              <BusinessName />
              <p className="flex items-center gap-1.5 text-xs text-muted">
                <span
                  aria-hidden
                  className={cn(
                    "size-1.5 rounded-full",
                    handedOver ? "bg-warn" : "bg-good",
                  )}
                />
                {handedOver ? "Your team is asked to reply" : "Chatbot answers"}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Start this chat again"
              className="-mr-2"
              onClick={() => dispatch({ type: "start", script })}
            >
              <RotateCcw size={17} />
            </Button>
          </div>
          <div
            ref={log}
            role="log"
            tabIndex={0}
            aria-label="Sample chat"
            className="flex flex-1 flex-col gap-2 overflow-y-auto scroll-smooth bg-page p-4 focus-visible:-outline-offset-2"
          >
            {lines.map((line, index) => (
              <Bubble key={index} from={line.from}>
                {line.text}
              </Bubble>
            ))}
            {!waiting && !finished && step.kind !== "lead" && <Typing />}
          </div>
          <div className="border-t border-line p-3">
            {finished ? (
              <Button asChild variant="accent" className="enter w-full">
                <Link href={`/register?template=${script.id}`}>
                  Use this chatbot for my business
                </Link>
              </Button>
            ) : (
              <>
                <div className="scrollbar-none mb-2 flex min-h-11 gap-2 overflow-x-auto">
                  {ask?.replies.map((reply) => (
                    <button
                      key={reply}
                      type="button"
                      onClick={() => answer(reply)}
                      className="enter min-h-11 shrink-0 cursor-pointer whitespace-nowrap rounded-xl border border-link px-3.5 text-sm font-semibold text-link transition-colors hover:bg-tint"
                    >
                      {reply}
                    </button>
                  ))}
                </div>
                <form
                  className="flex gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    answer(typed);
                  }}
                >
                  <input
                    aria-label="Your answer as a customer"
                    placeholder="Or type your own answer"
                    className="input"
                    maxLength={80}
                    value={typed}
                    onChange={(event) => setTyped(event.target.value)}
                  />
                  <Button size="icon" aria-label="Send" disabled={!ask}>
                    <SendHorizontal size={18} />
                  </Button>
                </form>
              </>
            )}
          </div>
        </div>
        <Slip
          rows={script.steps
            .filter((item): item is Ask => item.kind === "ask")
            .map(({ field, label }) => ({ label, value: values[field] }))}
          done={
            finished ? (saved ? "Saved to leads" : "Passed to your team") : null
          }
        />
      </div>
    </div>
  );
}
/** What the business receives: a slip that fills in while the customer answers. */
function Slip({
  rows,
  done,
}: {
  rows: { label: string; value?: string }[];
  done: string | null;
}) {
  return (
    <div className="self-end drop-shadow-xl sm:-ml-5 sm:mb-8 sm:rotate-[1.5deg]">
      <div className="slip px-5 pb-6 pt-7 sm:pl-10">
        <p className="font-display text-base font-extrabold">You receive</p>
        <dl className="mt-3 space-y-3">
          {rows.map(({ label, value }) => (
            <div key={label}>
              <dt className="text-xs opacity-70">{label}</dt>
              <dd className="min-h-7 border-b-2 border-dotted border-current/30 pb-0.5 font-semibold wrap-anywhere">
                {value && <span className="written block">{value}</span>}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 flex h-8 items-center">
          {done ? (
            <span className="stamp rounded-md border-2 px-2 py-0.5 text-sm font-extrabold">
              {done}
            </span>
          ) : (
            <span className="text-xs opacity-70">Fills in as you answer</span>
          )}
        </p>
      </div>
    </div>
  );
}
/** The visitor's own business name makes the demo theirs, and later fills the sign-up form. */
export const businessKey = "business-name";
const changed = "business-name-changed";
function useBusiness() {
  const [name, setName] = useState("");
  useEffect(() => {
    const read = () => setName(sessionStorage.getItem(businessKey) ?? "");
    read();
    addEventListener(changed, read);
    return () => removeEventListener(changed, read);
  }, []);
  return name;
}
const BusinessInitial = () => (
  <>{useBusiness().trim().charAt(0).toUpperCase() || "Y"}</>
);
function BusinessName() {
  return (
    <input
      aria-label="Try it with your business name"
      placeholder="Type your business name"
      maxLength={60}
      autoComplete="organization"
      className="block w-full truncate rounded-md bg-transparent font-semibold outline-none placeholder:text-ink placeholder:underline placeholder:decoration-dotted placeholder:underline-offset-4 focus:placeholder:opacity-40"
      value={useBusiness()}
      onChange={(event) => {
        sessionStorage.setItem(businessKey, event.target.value);
        dispatchEvent(new Event(changed));
      }}
    />
  );
}
