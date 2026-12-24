"use client";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bot,
  FlaskConical,
  Headset,
  MessageSquare,
  Search,
} from "lucide-react";
import type {
  ConversationRecord,
  Member,
  PageResult,
} from "@portalflow/shared";
import {
  Alert,
  Button,
  cn,
  Dialog,
  Empty,
  Field,
  Input,
  Loading,
  Select,
  Textarea,
} from "@portalflow/ui";
import { api, post } from "../../lib/api";
import { fullNumber, when } from "../../lib/format";
import { Avatar } from "../avatar";
import { Chips, SearchBox, useSettled } from "../filters";
import { useAction } from "../parts";
import { useIdentity, useLive } from "../workspace";
const filters = {
  open: "status=OPEN",
  waiting: "waiting=true",
  closed: "status=CLOSED",
};
export type Show = keyof typeof filters;
export const shows: [Show, string][] = [
  ["open", "Open"],
  ["waiting", "Waiting for you"],
  ["closed", "Closed"],
];
export function ChatList({
  show,
  selected,
  members,
  onShow,
  onOpen,
}: {
  show: Show;
  selected: string;
  members: Member[] | undefined;
  onShow: (show: Show) => void;
  onOpen: (id: string) => void;
}) {
  const me = useIdentity(),
    live = useLive();
  const [typed, setTyped] = useState(""),
    [person, setPerson] = useState(""),
    [page, setPage] = useState(1),
    [trying, setTrying] = useState(false),
    [expected, setExpected] = useState("");
  const search = useSettled(typed.trim());
  const list = useQuery({
    queryKey: ["inbox", me.tenant.id, show, search, person, page],
    queryFn: () =>
      api<PageResult<ConversationRecord>>(
        // A search looks through every chat, whatever its state.
        `/conversations?page=${page}&${search ? `search=${encodeURIComponent(search)}` : filters[show]}${person ? `&assignedUserId=${person}` : ""}`,
      ),
    placeholderData: (previous) => previous,
    refetchInterval: 10000,
  });
  const { data } = list,
    writable = me.role !== "VIEWER";
  // A test message opens its chat as soon as the system has taken it in.
  const arrived =
    expected && data?.items.find((chat) => chat.contact.phone === expected)?.id;
  useEffect(() => {
    if (!arrived) return;
    setExpected("");
    onOpen(arrived);
  }, [arrived, onOpen]);
  const tryButton = writable && (
    <Button variant="outline" size="small" onClick={() => setTrying(true)}>
      <FlaskConical aria-hidden size={16} />
      Test as a customer
    </Button>
  );
  return (
    <>
      <div className="space-y-3 border-b border-line p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold">Inbox</h1>
            <p
              title={live ? "New messages appear at once" : undefined}
              className="flex items-center gap-1.5 whitespace-nowrap text-xs text-muted"
            >
              <span
                aria-hidden
                className={cn(
                  "size-1.5 rounded-full",
                  live ? "bg-good" : "bg-warn",
                )}
              />
              {live ? "Live" : "Updates every 10 seconds"}
            </p>
          </div>
          {tryButton}
        </div>
        <SearchBox
          label="Search chats"
          placeholder="Search by name or number"
          value={typed}
          onChange={(value) => {
            setTyped(value);
            setPage(1);
          }}
        />
        {!search && (
          <Chips
            label="Which chats"
            className="-mx-4 px-4"
            options={shows}
            value={show}
            onChange={(id) => {
              onShow(id);
              setPage(1);
            }}
          />
        )}
        {(members?.length ?? 0) > 1 && (
          <Select
            aria-label="Whose chats"
            value={person}
            onChange={(e) => {
              setPerson(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Chats of the whole team</option>
            {members!.map((member) => (
              <option key={member.id} value={member.user.id}>
                {member.user.id === me.user.id
                  ? "My chats"
                  : `Chats of ${member.user.name}`}
              </option>
            ))}
          </Select>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {list.error && <Alert className="m-4">{list.error.message}</Alert>}
        {list.isPending && <Loading label="Loading chats" className="p-4" />}
        {expected && (
          <p className="enter px-4 pt-4 text-sm text-muted">
            The chatbot is answering your test…
          </p>
        )}
        {data?.total === 0 && (
          <Empty
            icon={<MessageSquare size={26} />}
            title={
              search
                ? "Nothing found"
                : show === "waiting"
                  ? "Nobody is waiting"
                  : "No chats here"
            }
            action={!search && show === "open" && tryButton}
          >
            {search
              ? "Try another name, or a part of the number."
              : show === "waiting"
                ? "Chats appear here when the chatbot passes a customer to your team."
                : show === "closed"
                  ? "Chats that your team closes go here."
                  : "Customer chats appear here by themselves. Until then, write as a customer to see your chatbot answer."}
          </Empty>
        )}
        <ul>
          {data?.items.map((chat) => {
            const last = chat.messages[0];
            return (
              <li key={chat.id} className="border-b border-line">
                <button
                  type="button"
                  aria-current={selected === chat.id || undefined}
                  className={cn(
                    "flex w-full cursor-pointer gap-3 px-4 py-3.5 text-left transition-colors",
                    selected === chat.id ? "bg-tint" : "hover:bg-page",
                  )}
                  onClick={() => onOpen(chat.id)}
                >
                  <Avatar name={chat.contact.name} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span
                        className={cn(
                          "truncate text-sm",
                          chat.unread ? "font-extrabold" : "font-semibold",
                        )}
                      >
                        {chat.contact.name}
                      </span>
                      {last && (
                        <span className="shrink-0 text-xs text-muted">
                          {when(last.createdAt, me.tenant.timezone)}
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 flex items-center gap-2">
                      <span
                        className={cn(
                          "min-w-0 flex-1 truncate text-sm",
                          chat.unread ? "text-ink" : "text-muted",
                        )}
                      >
                        {last?.text ?? "No messages yet"}
                      </span>
                      {chat.unread && (
                        <span
                          aria-label="Not read"
                          role="img"
                          className="size-2.5 shrink-0 rounded-full bg-accent ring-1 ring-accent-strong"
                        />
                      )}
                    </span>
                    <span className="mt-1.5 flex items-center gap-1.5 text-xs text-muted">
                      {chat.humanTakeover ? (
                        <Headset aria-hidden size={13} />
                      ) : (
                        <Bot aria-hidden size={13} />
                      )}
                      {chat.humanTakeover
                        ? "Your team answers"
                        : "Chatbot answers"}
                      {!chat.connectionId && " · Test"}
                      {search && chat.status === "CLOSED" && " · Closed"}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      {data && data.total > data.limit && (
        <div className="flex items-center justify-between border-t border-line px-3 py-2 text-sm text-muted">
          <Button
            variant="ghost"
            size="small"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Newer
          </Button>
          Page {page} of {Math.ceil(data.total / data.limit)}
          <Button
            variant="ghost"
            size="small"
            disabled={page * data.limit >= data.total}
            onClick={() => setPage(page + 1)}
          >
            Older
          </Button>
        </div>
      )}
      {trying && (
        <TestMessage
          onClose={() => setTrying(false)}
          onSent={(phone) => {
            setTrying(false);
            setTyped("");
            setPerson("");
            setPage(1);
            onShow("open");
            setExpected(phone);
          }}
        />
      )}
    </>
  );
}
/** A number from the range that is reserved for examples, so it belongs to nobody. */
const example = () =>
  `+1555${String(crypto.getRandomValues(new Uint32Array(1))[0]! % 10000000).padStart(7, "0")}`;
function TestMessage({
  onClose,
  onSent,
}: {
  onClose: () => void;
  onSent: (phone: string) => void;
}) {
  const { busy, run, problem } = useAction("inbox"),
    [phone, setPhone] = useState(example),
    [text, setText] = useState("Hi");
  return (
    <Dialog title="Test as a customer" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (event) => {
          event.preventDefault();
          if (
            await run(async () => {
              await post("/whatsapp/mock/inbound", {
                externalId: crypto.randomUUID(),
                phone: fullNumber(phone),
                text,
              });
            })
          )
            onSent(fullNumber(phone));
        }}
      >
        <p className="text-sm leading-relaxed text-muted">
          Your published chatbot answers this message. Nothing goes to WhatsApp
          and nothing counts toward your plan.
        </p>
        <Field label="What the customer writes">
          <Textarea
            required
            autoFocus
            maxLength={1000}
            className="min-h-20"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </Field>
        <Field
          label="Phone number of the customer"
          hint="Made up. The same number again goes on with the same chat."
        >
          <Input
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </Field>
        {problem}
        <Button className="w-full" loading={busy}>
          Send the test message
        </Button>
      </form>
    </Dialog>
  );
}
