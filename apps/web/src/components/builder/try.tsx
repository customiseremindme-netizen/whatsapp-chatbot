"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { RotateCcw, SendHorizontal } from "lucide-react";
import {
  rehearse,
  stepName,
  type Flow,
  type MessageRecord,
  type PageResult,
  type Rehearsal,
} from "@portalflow/shared";
import { Alert, Button, cn, Notice } from "@portalflow/ui";
import { api, post } from "../../lib/api";
import { duration } from "../../lib/flow-canvas";
import { message, time } from "../../lib/format";
import { answerLabel } from "../../lib/labels";
import { Bubble, Typing } from "../chat";
import { useIdentity } from "../workspace";
/** Two ways to try a chatbot: the draft right here, or the published one as a real customer. */
export function Try({
  botId,
  flow,
  published,
  editable,
  onStep,
  onOpen,
}: {
  botId: string;
  flow: Flow;
  published: number | null;
  editable: boolean;
  /** Tells the drawing which step the chat has reached. */
  onStep: (id: string) => void;
  onOpen: (id: string) => void;
}) {
  const [full, setFull] = useState(false),
    [round, setRound] = useState(0);
  const again = () => {
    onStep("");
    setRound(round + 1);
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 border-b border-line px-5 py-3">
        <div
          role="group"
          aria-label="Kind of test"
          className="grid flex-1 grid-cols-2 gap-1 rounded-xl bg-sunken p-1 text-sm font-semibold"
        >
          {[
            { title: "Your draft", value: false },
            { title: "Published", value: true },
          ].map(({ title, value }) => (
            <button
              key={title}
              type="button"
              aria-pressed={full === value}
              className={cn(
                "min-h-9 cursor-pointer rounded-lg transition-colors",
                full === value
                  ? "bg-surface text-ink shadow-sm"
                  : "text-muted hover:text-ink",
              )}
              onClick={() => {
                setFull(value);
                again();
              }}
            >
              {title}
            </button>
          ))}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Start again"
          title="Start again"
          onClick={again}
        >
          <RotateCcw size={17} />
        </Button>
      </div>
      {full ? (
        <FullTest
          key={round}
          botId={botId}
          published={published}
          editable={editable}
          onStep={onStep}
        />
      ) : (
        <DraftTest key={round} flow={flow} onStep={onStep} onOpen={onOpen} />
      )}
    </div>
  );
}
function Log({
  label,
  size,
  children,
}: React.PropsWithChildren<{ label: string; size: number }>) {
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [size]);
  return (
    <div
      ref={log}
      role="log"
      tabIndex={0}
      aria-label={label}
      className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto scroll-smooth bg-page p-4 focus-visible:-outline-offset-2"
    >
      {children}
    </div>
  );
}
function Reply({
  disabled,
  loading = false,
  onSend,
}: {
  disabled: boolean;
  loading?: boolean;
  onSend: (text: string) => void;
}) {
  const [typed, setTyped] = useState("");
  return (
    <form
      className="flex gap-2 border-t border-line p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!typed.trim() || disabled) return;
        onSend(typed.trim());
        setTyped("");
      }}
    >
      <input
        aria-label="Write as a customer"
        placeholder="Write as a customer"
        className="input"
        maxLength={1000}
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
      />
      <Button
        size="icon"
        aria-label="Send as a customer"
        disabled={disabled}
        loading={loading}
      >
        <SendHorizontal size={18} />
      </Button>
    </form>
  );
}
function Choices({
  options,
  disabled,
  onPick,
}: {
  options: { id: string; title: string }[];
  disabled: boolean;
  onPick: (option: { id: string; title: string }) => void;
}) {
  return (
    <div className="enter flex max-w-[85%] flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          disabled={disabled}
          className="min-h-10 cursor-pointer rounded-xl border border-link bg-surface px-3.5 text-sm font-semibold text-link transition-colors hover:bg-tint disabled:cursor-default disabled:border-line disabled:text-muted"
          onClick={() => onPick(option)}
        >
          {option.title}
        </button>
      ))}
    </div>
  );
}
function Answers({ values }: { values: Record<string, string> }) {
  const rows = Object.entries(values).filter(([name]) => name !== "phone");
  return (
    rows.length > 0 && (
      <dl className="mt-2 space-y-1">
        {rows.map(([name, value]) => (
          <div key={name} className="flex gap-2">
            <dt className="text-muted">{answerLabel(name)}:</dt>
            <dd className="font-semibold wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
    )
  );
}
/** Runs the draft on this page. Nothing is sent, saved or counted. */
function DraftTest({
  flow,
  onStep,
  onOpen,
}: {
  flow: Flow;
  onStep: (id: string) => void;
  onOpen: (id: string) => void;
}) {
  const [play, setPlay] = useState<Rehearsal>(() => {
      const start = flow.nodes.find((n) => n.type === "start")?.data;
      return rehearse(flow, null, {
        text: (start?.trigger === "keyword" && start.value) || "Hi",
      });
    }),
    [shown, setShown] = useState(1);
  const next = play.lines[shown],
    settled = !next;
  useEffect(() => {
    if (!next) return;
    const timer = setTimeout(
      () => setShown(shown + 1),
      next.from === "customer" ? 0 : 600,
    );
    return () => clearTimeout(timer);
  }, [next, shown]);
  useEffect(() => {
    if (settled) onStep(play.at);
  }, [settled, play.at, onStep]);
  const stopped = play.state === "FAILED",
    over = ["HANDOFF", "COMPLETED", "FAILED"].includes(play.state);
  const step = flow.nodes.find((n) => n.id === play.at);
  return (
    <>
      <Log label="Test chat" size={shown + (settled ? 1 : 0)}>
        {play.lines.slice(0, shown).map((line, index) => (
          <Bubble key={index} from={line.from}>
            {line.text}
          </Bubble>
        ))}
        {next?.from === "chatbot" && <Typing />}
        {settled && play.state === "WAITING" && step && (
          <Choices
            options={step.type === "ask" ? [] : step.data.options}
            disabled={false}
            onPick={({ id, title }) =>
              setPlay(rehearse(flow, play, { text: title, optionId: id }))
            }
          />
        )}
        {settled && play.state === "SLEEPING" && step && (
          <Notice className="enter mt-2">
            <p>Here it waits {duration(step.data.delaySeconds)}.</p>
            <Button
              type="button"
              variant="outline"
              size="small"
              className="mt-2"
              onClick={() => setPlay(rehearse(flow, play, "continue"))}
            >
              Skip the wait
            </Button>
          </Notice>
        )}
        {settled && over && (
          <Notice
            tone={stopped ? "warning" : "info"}
            className="enter mt-2 shrink-0"
          >
            <p className="font-bold">
              {stopped
                ? "It stops here, because no step follows."
                : play.state === "HANDOFF"
                  ? "Now a person from your team replies."
                  : "The chatbot is done."}
            </p>
            {stopped ? (
              <Button
                type="button"
                variant="outline"
                size="small"
                className="mt-2"
                onClick={() => onOpen(play.at)}
              >
                Open “{step && stepName(step)}”
              </Button>
            ) : (
              <>
                <p className="mt-1">
                  {play.leadSaved ? "You get this lead:" : "No lead is saved."}
                </p>
                {play.leadSaved && <Answers values={play.values} />}
                {play.tags.length > 0 && (
                  <p className="mt-1">Tags: {play.tags.join(", ")}</p>
                )}
              </>
            )}
          </Notice>
        )}
      </Log>
      <Reply
        disabled={!settled || over}
        onSend={(text) => setPlay(rehearse(flow, play, { text }))}
      />
    </>
  );
}
interface Execution {
  id: string;
  status: string;
  conversationId: string;
  currentNode: string;
  steps: number;
  wakeAt: string | null;
  waitExpiresAt: string | null;
  variables: Record<string, string>;
  error: string | null;
  contact: { phone: string };
}
const states: Record<string, string> = {
  RUNNING: "The chatbot is working",
  WAITING: "The chatbot waits for an answer",
  SLEEPING: "The chatbot pauses",
  PAUSED: "A person took over",
  HANDOFF: "Passed to your team",
  COMPLETED: "The chatbot is done",
  TIMED_OUT: "Stopped, because no answer came in time",
  CANCELLED: "Stopped",
  FAILED: "Stopped by a problem",
};
/** A made-up number from the range that is reserved for examples. */
const sender = () =>
  `+1555${String(crypto.getRandomValues(new Uint32Array(1))[0]! % 10000000).padStart(7, "0")}`;
/** Sends test messages through the real system, which also saves the contact and the lead. */
function FullTest({
  botId,
  published,
  editable,
  onStep,
}: {
  botId: string;
  published: number | null;
  editable: boolean;
  onStep: (id: string) => void;
}) {
  const me = useIdentity(),
    [phone] = useState(sender),
    [sending, setSending] = useState(false),
    [error, setError] = useState("");
  const executions = useQuery({
    queryKey: ["executions", botId],
    queryFn: () => api<Execution[]>(`/bots/${botId}/executions`),
    refetchInterval: 1500,
    enabled: !!published,
  });
  const execution = executions.data?.find((e) => e.contact.phone === phone);
  const chat = useQuery({
    queryKey: ["test-messages", execution?.conversationId],
    queryFn: () =>
      api<PageResult<MessageRecord>>(
        `/conversations/${execution!.conversationId}/messages?limit=100`,
      ),
    enabled: !!execution,
    refetchInterval: 1500,
  });
  const lines = chat.data?.items ?? [],
    at = execution?.currentNode ?? "";
  useEffect(() => onStep(at), [at, onStep]);
  async function send(
    text: string,
    reply?: { messageId: string; optionId: string },
  ) {
    setSending(true);
    setError("");
    try {
      await post(`/bots/${botId}/simulate`, {
        externalId: crypto.randomUUID(),
        phone,
        text,
        ...(reply ? { reply } : {}),
      });
      await executions.refetch();
    } catch (e) {
      setError(message(e));
    } finally {
      setSending(false);
    }
  }
  if (!published)
    return (
      <p className="p-5 text-sm leading-relaxed text-muted">
        This test needs a published chatbot. Press Publish first, or try your
        draft.
      </p>
    );
  const problem = error || executions.error?.message || chat.error?.message;
  return (
    <>
      <Log label="Test chat" size={lines.length}>
        {!lines.length && (
          <p className="text-sm leading-relaxed text-muted">
            Write a message to begin. This works as with a real customer: it
            saves a test contact and a lead, which you can delete later. Nothing
            goes to WhatsApp.
          </p>
        )}
        {lines.map((line) => (
          <div key={line.id} className="contents">
            <Bubble
              from={line.direction === "INBOUND" ? "customer" : "chatbot"}
            >
              {line.text}
            </Bubble>
            {line.interactive && (
              <Choices
                options={line.interactive.options}
                disabled={
                  !editable ||
                  sending ||
                  execution?.status !== "WAITING" ||
                  !["SENT", "DELIVERED", "READ"].includes(line.status) ||
                  line.idempotencyKey !==
                    `bot:${execution.id}:${execution.currentNode}:${execution.steps}`
                }
                onPick={({ id, title }) =>
                  void send(title, { messageId: line.id, optionId: id })
                }
              />
            )}
          </div>
        ))}
      </Log>
      {execution && (
        <div className="border-t border-line px-5 py-3 text-xs leading-relaxed">
          <p className="font-bold">
            {states[execution.status] ?? execution.status}
          </p>
          {execution.wakeAt && (
            <p className="text-muted">
              Goes on at {time(execution.wakeAt, me.tenant.timezone)}
            </p>
          )}
          {execution.waitExpiresAt && (
            <p className="text-muted">
              Waits until {time(execution.waitExpiresAt, me.tenant.timezone)}
            </p>
          )}
          {execution.error && <p className="text-bad">{execution.error}</p>}
          <Answers values={execution.variables} />
          <Link
            href={`/dashboard/inbox?chat=${execution.conversationId}`}
            className="mt-1 inline-flex min-h-8 items-center font-semibold text-link hover:underline"
          >
            Open this chat in the inbox
          </Link>
        </div>
      )}
      {problem && <Alert className="mx-4 my-3">{problem}</Alert>}
      <Reply
        disabled={!editable || sending}
        loading={sending}
        onSend={(text) => void send(text)}
      />
    </>
  );
}
