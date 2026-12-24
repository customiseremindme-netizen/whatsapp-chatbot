"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import type { ConversationRecord, Member } from "@portalflow/shared";
import {
  Alert,
  Button,
  cn,
  Field,
  Select,
  Status,
  Textarea,
} from "@portalflow/ui";
import { api, post } from "../../lib/api";
import { time } from "../../lib/format";
import { useAction } from "../parts";
import { useIdentity } from "../workspace";
interface Note {
  id: string;
  authorId: string | null;
  text: string;
  createdAt: string;
}
/** Beside the chat on a wide screen, and a sheet above it on a smaller one. */
export function Details({
  chat,
  members,
  writable,
  open,
  onClose,
}: {
  chat: ConversationRecord;
  members: Member[] | undefined;
  writable: boolean;
  open: boolean;
  onClose: () => void;
}) {
  const me = useIdentity(),
    { busy, run, problem } = useAction("inbox", "conversation", "notes"),
    [text, setText] = useState("");
  const notes = useQuery({
    queryKey: ["notes", me.tenant.id, chat.id],
    queryFn: () => api<Note[]>(`/conversations/${chat.id}/notes`),
  });
  const { contact } = chat;
  const rows = [
    ["Phone", contact.phone],
    ["Email", contact.email],
    ["Company", contact.company],
  ].filter(([, value]) => value);
  return (
    <>
      {open && (
        <button
          type="button"
          aria-label="Close customer details"
          className="fixed inset-0 z-30 cursor-default bg-black/40 xl:hidden"
          onClick={onClose}
        />
      )}
      <aside
        aria-label="Customer details"
        onKeyDown={(event) => event.key === "Escape" && onClose()}
        className={cn(
          "w-80 shrink-0 overflow-y-auto border-l border-line bg-surface p-5 xl:block",
          open
            ? "enter max-xl:fixed max-xl:inset-y-0 max-xl:right-0 max-xl:z-40 max-xl:shadow-2xl"
            : "max-xl:hidden",
        )}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-bold">Customer</h2>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Close"
            className="-mr-2 xl:hidden"
            onClick={onClose}
          >
            <X size={18} />
          </Button>
        </div>
        <dl className="mt-3 space-y-2.5 text-sm">
          {rows.map(([name, value]) => (
            <div key={name}>
              <dt className="text-xs text-muted">{name}</dt>
              <dd className="font-medium wrap-anywhere">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 flex flex-wrap gap-1.5">
          {contact.optedOutAt ? (
            <Status tone="bad">No more messages</Status>
          ) : (
            contact.optedInAt && <Status tone="good">Accepts offers</Status>
          )}
          {contact.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full bg-tint px-2.5 py-1 text-xs font-semibold text-link"
            >
              {tag}
            </span>
          ))}
        </div>
        <Field label="Who takes care of this chat?" className="mt-6">
          <Select
            disabled={!writable || busy}
            value={chat.assignedUserId ?? ""}
            onChange={(event) => {
              const userId = event.target.value || null;
              void run(async () => {
                await post(`/conversations/${chat.id}/assign`, { userId });
                return userId
                  ? `${members?.find((m) => m.user.id === userId)?.user.name} takes care of this chat.`
                  : "Nobody has this chat now.";
              });
            }}
          >
            <option value="">Nobody yet</option>
            {members
              ?.filter((member) => member.role !== "VIEWER")
              .map((member) => (
                <option key={member.id} value={member.user.id}>
                  {member.user.name}
                </option>
              ))}
          </Select>
        </Field>
        <h3 className="mt-7 text-sm font-bold">Notes for your team</h3>
        <p className="mt-1 text-xs text-muted">The customer never sees them.</p>
        {writable && (
          <form
            className="mt-3"
            onSubmit={async (event) => {
              event.preventDefault();
              if (
                await run(async () => {
                  await post(`/conversations/${chat.id}/notes`, { text });
                })
              )
                setText("");
            }}
          >
            <Textarea
              aria-label="Internal note"
              required
              maxLength={4000}
              placeholder="Wants delivery before Friday"
              className="min-h-20"
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
            <Button
              variant="outline"
              size="small"
              className="mt-2"
              loading={busy}
            >
              Add note
            </Button>
          </form>
        )}
        {problem && <div className="mt-3">{problem}</div>}
        {notes.error && <Alert className="mt-3">{notes.error.message}</Alert>}
        <ul className="mt-4 space-y-2.5">
          {notes.data?.map((note) => (
            <li
              key={note.id}
              className="enter rounded-xl bg-warn-soft p-3 text-sm leading-relaxed"
            >
              <p className="whitespace-pre-line wrap-anywhere">{note.text}</p>
              <p className="mt-1 text-xs text-warn">
                {members?.find((m) => m.user.id === note.authorId)?.user.name ??
                  "Your team"}
                , {time(note.createdAt, me.tenant.timezone)}
              </p>
            </li>
          ))}
        </ul>
      </aside>
    </>
  );
}
