"use client";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Monitor, Smartphone } from "lucide-react";
import {
  Alert,
  Button,
  Card,
  Loading,
  Status,
  useConfirm,
} from "@portalflow/ui";
import { api, post } from "../../lib/api";
import { time } from "../../lib/format";
import { useAction } from "../parts";
import { useIdentity } from "../workspace";
interface Session {
  id: string;
  device: string;
  createdAt: string;
  updatedAt: string;
}
export function Devices() {
  const me = useIdentity(),
    router = useRouter(),
    client = useQueryClient(),
    confirm = useConfirm(),
    { busy, run, problem } = useAction("sessions");
  const sessions = useQuery({
    queryKey: ["sessions"],
    queryFn: () => api<Session[]>("/auth/sessions"),
  });
  const { data } = sessions;
  // The device in use comes first.
  const list = data && [
    ...data.filter((session) => session.id === me.sessionId),
    ...data.filter((session) => session.id !== me.sessionId),
  ];
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Where you are signed in</h2>
          <p className="mt-1 text-sm text-muted">
            Sign out any device that you do not know, then change your password.
          </p>
        </div>
        {(list?.length ?? 0) > 1 && (
          <Button
            variant="outline"
            disabled={busy}
            onClick={async () => {
              if (
                await confirm({
                  title: "Sign out all other devices?",
                  text: "You stay signed in here. Every other phone and computer has to sign in again.",
                  action: "Sign out the others",
                })
              )
                await run(async () => {
                  const { revoked } = await post<{ revoked: number }>(
                    "/auth/sessions/revoke-others",
                  );
                  return revoked === 1
                    ? "One device is signed out."
                    : `${revoked} devices are signed out.`;
                });
            }}
          >
            Sign out all others
          </Button>
        )}
      </div>
      {(problem || sessions.error) && (
        <div className="mt-4">
          {problem || <Alert>{sessions.error?.message}</Alert>}
        </div>
      )}
      {sessions.isPending && (
        <Loading label="Loading your devices" rows={2} className="mt-5" />
      )}
      <ul className="mt-4">
        {list?.map((session) => {
          const here = session.id === me.sessionId,
            Icon = /Android|iPhone|iPad/.test(session.device)
              ? Smartphone
              : Monitor;
          return (
            <li
              key={session.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-line py-4 last:pb-0"
            >
              <span
                aria-hidden
                className="grid size-10 shrink-0 place-content-center rounded-xl bg-tint text-link"
              >
                <Icon size={19} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                  {session.device}
                  {here && <Status tone="good">This device</Status>}
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  Last used {time(session.updatedAt, me.tenant.timezone)}.
                  Signed in {time(session.createdAt, me.tenant.timezone)}.
                </p>
              </div>
              <Button
                variant="outline"
                size="small"
                disabled={busy}
                aria-label={`Sign out ${session.device}${here ? ", this device" : ""}`}
                onClick={() =>
                  void run(async () => {
                    await api(`/auth/sessions/${session.id}`, {
                      method: "DELETE",
                    });
                    if (!here) return `${session.device} is signed out.`;
                    client.clear();
                    router.replace("/login");
                  })
                }
              >
                Sign out
              </Button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
