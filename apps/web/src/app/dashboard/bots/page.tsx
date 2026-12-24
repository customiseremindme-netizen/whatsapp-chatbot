"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Plus, Workflow } from "lucide-react";
import {
  Alert,
  Button,
  Dialog,
  Empty,
  Loading,
  PageHeader,
  Status,
} from "@portalflow/ui";
import { useAction } from "../../../components/parts";
import { TemplatePicker } from "../../../components/template-picker";
import { Upgrade, usePlan } from "../../../components/upgrade";
import { useIdentity } from "../../../components/workspace";
import { api, post } from "../../../lib/api";
import { day } from "../../../lib/format";
interface Bot {
  id: string;
  name: string;
  publishedVersion: number | null;
  updatedAt: string;
}
export default function Bots() {
  const me = useIdentity(),
    router = useRouter(),
    [open, setOpen] = useState<"pick" | "full" | null>(null),
    { busy, run, problem } = useAction("bots", "subscription"),
    { full } = usePlan();
  const bots = useQuery({
    queryKey: ["bots", me.tenant.id],
    queryFn: () => api<Bot[]>("/bots"),
  });
  const editable = ["OWNER", "ADMIN", "MANAGER"].includes(me.role);
  const add = editable && (
    <Button onClick={() => setOpen(full("bots") ? "full" : "pick")}>
      <Plus aria-hidden size={17} />
      New chatbot
    </Button>
  );
  return (
    <>
      <PageHeader title="Chatbots" action={!!bots.data?.length && add}>
        A published chatbot answers your customers. Changes stay a draft until
        you publish again.
      </PageHeader>
      {bots.error && <Alert>{bots.error.message}</Alert>}
      {bots.isPending && <Loading label="Loading your chatbots" />}
      {bots.data?.length === 0 && (
        <div className="rounded-2xl border border-line bg-surface">
          <Empty
            icon={<Workflow size={26} />}
            title="No chatbot yet"
            action={add}
          >
            Pick a ready one, change the words and test it. Nothing reaches a
            customer until you publish.
          </Empty>
        </div>
      )}
      {!!bots.data?.length && (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {bots.data.map((bot) => (
            <li key={bot.id}>
              <Link
                href={`/dashboard/bots/${bot.id}`}
                className="group flex min-h-20 items-center gap-4 p-4 transition-colors hover:bg-page sm:px-6"
              >
                <span className="hidden size-11 shrink-0 place-content-center rounded-xl bg-tint text-link sm:grid">
                  <Workflow aria-hidden size={20} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{bot.name}</span>
                  <span className="mt-0.5 block text-sm text-muted">
                    Changed {day(bot.updatedAt, me.tenant.timezone)}
                  </span>
                </span>
                {bot.publishedVersion ? (
                  <Status tone="good">Answering</Status>
                ) : (
                  <Status tone="plain">Draft</Status>
                )}
                <ChevronRight
                  aria-hidden
                  size={18}
                  className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {open === "full" && (
        <Dialog title="Room for more chatbots" onClose={() => setOpen(null)}>
          <Upgrade limit="bots" />
        </Dialog>
      )}
      {open === "pick" && (
        <Dialog wide title="Pick a chatbot" onClose={() => setOpen(null)}>
          <TemplatePicker
            busy={busy}
            onPick={(template) =>
              void run(async () => {
                const bot = await post<Bot>("/bots", {
                  name: template.name,
                  template: template.id,
                });
                router.push(`/dashboard/bots/${bot.id}`);
              })
            }
          />
          {problem && <div className="mt-4">{problem}</div>}
        </Dialog>
      )}
    </>
  );
}
