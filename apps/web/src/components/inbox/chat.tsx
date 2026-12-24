"use client";
import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Clock,
  PanelRight,
  SendHorizontal,
  TriangleAlert,
} from "lucide-react";
import type {
  ConversationRecord,
  Member,
  MessageRecord,
  PageResult,
} from "@portalflow/shared";
import { Alert, Button, cn, Loading } from "@portalflow/ui";
import { api, post } from "../../lib/api";
import { clock, dayName } from "../../lib/format";
import { messageStates } from "../../lib/labels";
import { Avatar } from "../avatar";
import { useAction } from "../parts";
import { useIdentity } from "../workspace";
import { Details } from "./details";
const refresh = ["inbox", "conversation", "messages", "notes", "overview"];
interface Waiting {
  key: string;
  text: string;
}
export function Chat({
  id,
  members,
  onBack,
}: {
  id: string;
  members: Member[] | undefined;
  onBack: () => void;
}) {
  const me = useIdentity(),
    writable = me.role !== "VIEWER",
    { busy, run, problem } = useAction(...refresh);
  const [details, setDetails] = useState(false),
    [sending, setSending] = useState<Waiting[]>([]);
  const chat = useQuery({
    queryKey: ["conversation", me.tenant.id, id],
    queryFn: () => api<ConversationRecord>(`/conversations/${id}`),
    refetchInterval: 10000,
  });
  const messages = useInfiniteQuery({
    queryKey: ["messages", me.tenant.id, id],
    queryFn: ({ pageParam }) =>
      api<PageResult<MessageRecord>>(
        `/conversations/${id}/messages?limit=50&page=${pageParam}`,
      ),
    initialPageParam: 1,
    getNextPageParam: ({ page, limit, total }) =>
      page * limit < total ? page + 1 : undefined,
    refetchInterval: 10000,
  });
  const lines = useMemo(() => {
    const all = [...(messages.data?.pages ?? [])]
      .reverse()
      .flatMap((page) => page.items);
    // While new messages arrive, one can stand on two pages for a moment.
    return [...new Map(all.map((line) => [line.id, line])).values()];
  }, [messages.data]);
  const pending = sending.filter(
    ({ key }) => !lines.some((line) => line.idempotencyKey === key),
  );
  const { data } = chat,
    unread = data?.unread;
  useEffect(() => {
    if (!unread || !writable) return;
    void api(`/conversations/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ unread: false }),
    }).catch(() => {});
  }, [id, unread, writable]);
  if (!data)
    return (
      <div className="flex-1 p-5">
        {chat.error ? (
          <Alert>
            {chat.error.message}
            <Button
              variant="outline"
              size="small"
              className="mt-3 flex"
              onClick={onBack}
            >
              Back to all chats
            </Button>
          </Alert>
        ) : (
          <Loading label="Opening the chat" rows={5} />
        )}
      </div>
    );
  const patch = (status: ConversationRecord["status"]) =>
    run(async () => {
      await api(`/conversations/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      return status === "CLOSED" ? "Chat closed." : "Chat opened again.";
    });
  return (
    <>
      <section
        aria-label={`Chat with ${data.contact.name}`}
        className="flex min-w-0 flex-1 flex-col"
      >
        <header className="flex min-h-16 flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-surface px-3 py-2.5 sm:px-5">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Back to all chats"
            className="-ml-1 lg:hidden"
            onClick={onBack}
          >
            <ArrowLeft size={19} />
          </Button>
          <Avatar name={data.contact.name} className="max-sm:hidden" />
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-bold">{data.contact.name}</h2>
            <p className="truncate text-xs text-muted">
              <span className="xl:hidden">{data.contact.phone} · </span>
              {data.humanTakeover ? "Your team answers" : "Chatbot answers"}
            </p>
          </div>
          {writable && (
            <div className="flex gap-1.5 max-sm:order-last max-sm:w-full max-sm:[&>*]:flex-1">
              <Button
                variant={data.humanTakeover ? "outline" : "default"}
                size="small"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await post(
                      `/conversations/${id}/${data.humanTakeover ? "release" : "takeover"}`,
                    );
                    return data.humanTakeover
                      ? "The chatbot answers again."
                      : "The chatbot is quiet here. You answer now.";
                  })
                }
              >
                {data.humanTakeover ? "Back to chatbot" : "Take over"}
              </Button>
              <Button
                variant="outline"
                size="small"
                disabled={busy}
                onClick={() =>
                  void patch(data.status === "OPEN" ? "CLOSED" : "OPEN")
                }
              >
                {data.status === "OPEN" ? "Close chat" : "Open again"}
              </Button>
            </div>
          )}
          <Button
            variant="ghost"
            size="icon"
            aria-label="Customer details"
            aria-expanded={details}
            className="xl:hidden"
            onClick={() => setDetails(true)}
          >
            <PanelRight size={19} />
          </Button>
        </header>
        {(problem || messages.error) && (
          <div className="px-4 pt-4">
            {problem || <Alert>{messages.error?.message}</Alert>}
          </div>
        )}
        <History
          key={id}
          lines={lines}
          pending={pending}
          loading={messages.isPending}
          more={messages.hasNextPage}
          loadingMore={messages.isFetchingNextPage}
          onMore={() => void messages.fetchNextPage()}
          timezone={me.tenant.timezone}
        />
        <Composer
          key={`write-${id}`}
          chat={data}
          writable={writable}
          timezone={me.tenant.timezone}
          onSend={async (text) => {
            const key = crypto.randomUUID();
            setSending([...pending, { key, text }]);
            const sent = await run(async () => {
              await post(`/conversations/${id}/messages`, {
                text,
                idempotencyKey: key,
              });
            });
            if (!sent) setSending((all) => all.filter((m) => m.key !== key));
            return sent;
          }}
        />
      </section>
      <Details
        chat={data}
        members={members}
        writable={writable}
        open={details}
        onClose={() => setDetails(false)}
      />
    </>
  );
}
function History({
  lines,
  pending,
  loading,
  more,
  loadingMore,
  onMore,
  timezone,
}: {
  lines: MessageRecord[];
  pending: Waiting[];
  loading: boolean;
  more: boolean;
  loadingMore: boolean;
  onMore: () => void;
  timezone: string;
}) {
  const box = useRef<HTMLDivElement>(null),
    atEnd = useRef(true),
    before = useRef({ first: "", height: 0 });
  const first = lines[0]?.id ?? "",
    size = lines.length + pending.length;
  // New messages scroll into view, unless someone is reading further up.
  // Older messages appear above without moving what is on the screen.
  useLayoutEffect(() => {
    const area = box.current;
    if (!area) return;
    if (before.current.first && before.current.first !== first)
      area.scrollTop += area.scrollHeight - before.current.height;
    else if (atEnd.current) area.scrollTop = area.scrollHeight;
    before.current = { first, height: area.scrollHeight };
  }, [first, size]);
  return (
    <div
      ref={box}
      role="log"
      tabIndex={0}
      aria-label="Messages"
      className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto bg-page p-4 focus-visible:-outline-offset-2 sm:p-5"
      onScroll={({ currentTarget: area }) => {
        atEnd.current =
          area.scrollHeight - area.scrollTop - area.clientHeight < 80;
      }}
    >
      {loading && <Loading label="Loading messages" />}
      {more && (
        <Button
          variant="outline"
          size="small"
          className="mx-auto mb-2"
          loading={loadingMore}
          onClick={onMore}
        >
          Show earlier messages
        </Button>
      )}
      {lines.map((line, index) => {
        const name = dayName(line.createdAt, timezone),
          previous = lines[index - 1];
        return (
          <Fragment key={line.id}>
            {(!previous || dayName(previous.createdAt, timezone) !== name) && (
              <p className="mx-auto my-2 rounded-full bg-sunken px-3 py-1 text-xs font-semibold text-muted">
                {name}
              </p>
            )}
            <Message line={line} timezone={timezone} />
          </Fragment>
        );
      })}
      {pending.map(({ key, text }) => (
        <div
          key={key}
          className="enter w-fit max-w-[85%] self-end rounded-2xl rounded-br-md bg-brand px-3.5 py-2 text-sm leading-relaxed text-on-brand opacity-75 sm:max-w-[70%]"
        >
          <p className="whitespace-pre-line wrap-anywhere">{text}</p>
          <p className="mt-1 flex items-center justify-end gap-1 text-xs opacity-80">
            <Clock aria-hidden size={12} />
            Sending
          </p>
        </div>
      ))}
    </div>
  );
}
function Message({
  line,
  timezone,
}: {
  line: MessageRecord;
  timezone: string;
}) {
  const incoming = line.direction === "INBOUND",
    byBot = line.idempotencyKey.startsWith("bot:"),
    failed = line.status === "FAILED";
  return (
    <div
      className={cn(
        "enter w-fit max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed shadow-sm sm:max-w-[70%]",
        incoming
          ? "rounded-bl-md bg-surface"
          : cn(
              "self-end rounded-br-md",
              byBot ? "bg-tint" : "bg-brand text-on-brand",
            ),
      )}
    >
      <p className="whitespace-pre-line wrap-anywhere">{line.text}</p>
      {line.interactive && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {line.interactive.options.map((option) => (
            <li
              key={option.id}
              className="rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-semibold text-link"
            >
              {option.title}
            </li>
          ))}
        </ul>
      )}
      <p
        className={cn(
          "mt-1 flex items-center justify-end gap-1 text-xs",
          incoming || byBot ? "text-muted" : "opacity-80",
        )}
      >
        {!incoming && byBot && <span>Chatbot ·</span>}
        <time dateTime={line.createdAt}>{clock(line.createdAt, timezone)}</time>
        {!incoming && (
          <>
            · {messageStates[line.status] ?? line.status}
            {line.status === "SENT" && <Check aria-hidden size={13} />}
            {["DELIVERED", "READ"].includes(line.status) && (
              <CheckCheck aria-hidden size={13} />
            )}
          </>
        )}
      </p>
      {failed && (
        <p className="mt-1.5 flex gap-1.5 rounded-lg bg-bad-soft px-2.5 py-1.5 text-xs text-bad">
          <TriangleAlert aria-hidden size={14} className="mt-px shrink-0" />
          {line.error ?? "WhatsApp did not take this message."}
        </p>
      )}
    </div>
  );
}
const day = 86400000;
function Composer({
  chat,
  writable,
  timezone,
  onSend,
}: {
  chat: ConversationRecord;
  writable: boolean;
  timezone: string;
  onSend: (text: string) => Promise<boolean>;
}) {
  const [text, setText] = useState(""),
    [now, setNow] = useState(() => Date.now()),
    field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const until = chat.lastInboundAt
      ? new Date(chat.lastInboundAt).getTime() + day
      : 0,
    left = until - now;
  const closed = !writable
    ? "You can read this chat. Only agents and managers can reply."
    : chat.contact.optedOutAt
      ? "This person asked to receive no more messages."
      : left <= 0
        ? "WhatsApp allows replies for 24 hours after the customer’s last message. You can write again when they write to you."
        : "";
  if (closed)
    return (
      <p className="border-t border-line bg-surface p-4 text-sm leading-relaxed text-muted sm:px-5">
        {closed}
      </p>
    );
  const send = async () => {
    const message = text.trim();
    if (!message) return;
    setText("");
    field.current?.focus();
    // Nothing that someone wrote gets lost when sending fails.
    if (!(await onSend(message))) setText((later) => later || message);
  };
  return (
    <form
      className="border-t border-line bg-surface p-3 sm:px-5"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <div className="flex items-end gap-2">
        <textarea
          ref={field}
          aria-label="Reply message"
          rows={1}
          maxLength={4096}
          placeholder="Write a reply"
          className="input field-sizing-content max-h-40 resize-none py-2.5"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            // On a phone, the return key makes a new line, as in WhatsApp.
            if (
              event.key !== "Enter" ||
              event.shiftKey ||
              event.nativeEvent.isComposing ||
              matchMedia("(pointer: coarse)").matches
            )
              return;
            event.preventDefault();
            void send();
          }}
        />
        <Button size="icon" aria-label="Send reply" disabled={!text.trim()}>
          <SendHorizontal size={18} />
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted">
        {left < 3 * 3600000 &&
          `You can reply until ${clock(new Date(until).toISOString(), timezone)}. `}
        {!chat.connectionId && "Test chat, so nothing goes to a phone. "}
        {chat.humanTakeover
          ? "The chatbot is quiet in this chat."
          : "When you reply, the chatbot stops in this chat."}
      </p>
    </form>
  );
}
