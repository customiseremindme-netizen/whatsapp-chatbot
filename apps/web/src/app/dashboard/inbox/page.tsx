"use client";
import { useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { MessageSquare } from "lucide-react";
import type { Member } from "@portalflow/shared";
import { cn, Empty } from "@portalflow/ui";
import { Chat } from "../../../components/inbox/chat";
import { ChatList, shows, type Show } from "../../../components/inbox/list";
import { useIdentity } from "../../../components/workspace";
import { api } from "../../../lib/api";
/** The open chat is part of the address, so links to a chat work and "back" closes it. */
export default function Inbox() {
  const me = useIdentity(),
    router = useRouter(),
    path = usePathname(),
    query = useSearchParams();
  const chat = query.get("chat") ?? "",
    show: Show = shows.find(([id]) => id === query.get("show"))?.[0] ?? "open";
  const members = useQuery({
    queryKey: ["members", me.tenant.id],
    queryFn: () => api<Member[]>("/tenants/members"),
  });
  const go = useCallback(
    (next: { chat?: string; show?: Show }, replace = false) => {
      const params = new URLSearchParams();
      const target = { show, chat, ...next };
      if (target.show !== "open") params.set("show", target.show);
      if (target.chat) params.set("chat", target.chat);
      const address = params.size ? `${path}?${params}` : path;
      if (replace) router.replace(address, { scroll: false });
      else router.push(address, { scroll: false });
    },
    [router, path, show, chat],
  );
  const open = useCallback(
    // Only the step from the list to a chat needs a way back.
    (id: string) => go({ chat: id }, !!chat),
    [go, chat],
  );
  return (
    <div className="flex min-h-0 flex-1 border-line">
      {/* On a phone an open chat takes the place of the list and its title. */}
      {chat && <h1 className="sr-only lg:hidden">Inbox</h1>}
      <div
        className={cn(
          "w-full flex-col border-line bg-surface lg:flex lg:w-88 lg:shrink-0 lg:border-r",
          chat ? "hidden" : "flex",
        )}
      >
        <ChatList
          show={show}
          selected={chat}
          members={members.data}
          onShow={(next) => go({ show: next }, true)}
          onOpen={open}
        />
      </div>
      {chat ? (
        <Chat
          key={chat}
          id={chat}
          members={members.data}
          onBack={() => go({ chat: "" }, true)}
        />
      ) : (
        <div className="hidden flex-1 place-content-center bg-page lg:grid">
          <Empty icon={<MessageSquare size={26} />} title="Pick a chat">
            You read along while the chatbot answers, and take over with one
            press.
          </Empty>
        </div>
      )}
    </div>
  );
}
