"use client";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ContactRound,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Target,
  Users,
  Workflow,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  canManage,
  type Identity,
  type SubscriptionSummary,
  type WhatsAppConnectionRecord,
  type Workspace,
} from "@portalflow/shared";
import { Alert, Button, cn, Notice, Skeleton, toast } from "@portalflow/ui";
import { api, ApiError, post } from "../lib/api";
import { count, message } from "../lib/format";
import { roleNames } from "../lib/labels";
import { BrandName, Mark, SupportLink, ThemeButton } from "./branding";
import { useAction } from "./parts";
const IdentityContext = createContext<Identity | null>(null);
export function useIdentity() {
  const identity = useContext(IdentityContext);
  if (!identity) throw new Error("Workspace context missing");
  return identity;
}
const LiveContext = createContext(false);
/** True while the server reports new messages at once. */
export const useLive = () => useContext(LiveContext);
/** One connection for the whole panel. Everything that shows chats refreshes when one changes. */
function useLiveUpdates(tenantId: string | undefined) {
  const client = useQueryClient(),
    [live, setLive] = useState(false);
  useEffect(() => {
    if (!tenantId) return;
    let stop = () => {},
      left = false;
    void import("../lib/socket").then(({ io }) => {
      if (left) return;
      const socket = io(
        process.env.NEXT_PUBLIC_API_ORIGIN ?? "http://localhost:4000",
        { withCredentials: true, transports: ["websocket"] },
      );
      socket.on("ready", () => setLive(true));
      socket.on("disconnect", () => setLive(false));
      socket.on("connect_error", () => setLive(false));
      socket.on("inbox.changed", () => {
        for (const key of [
          "inbox",
          "conversation",
          "messages",
          "notes",
          "contacts",
          "leads",
          "overview",
        ])
          void client.invalidateQueries({ queryKey: [key] });
      });
      stop = () => {
        socket.disconnect();
        setLive(false);
      };
    });
    return () => {
      left = true;
      stop();
    };
  }, [tenantId, client]);
  return live;
}
type Item = [href: string, title: string, icon: LucideIcon];
/** Daily work first, then the chatbot, then the account. */
const daily: Item[] = [
    ["/dashboard", "Overview", LayoutDashboard],
    ["/dashboard/inbox", "Inbox", MessageSquare],
    ["/dashboard/leads", "Leads", Target],
    ["/dashboard/contacts", "Contacts", ContactRound],
  ],
  groups: Item[][] = [
    daily,
    [
      ["/dashboard/bots", "Chatbot Builder", Workflow],
      ["/dashboard/whatsapp", "WhatsApp number", Smartphone],
    ],
    [
      ["/dashboard/team", "Team", Users],
      ["/dashboard/billing", "Plan and usage", CreditCard],
      ["/dashboard/settings", "Settings", Settings],
      ["/dashboard/security", "Security", ShieldCheck],
    ],
  ],
  platform: Item = ["/admin", "Super admin", SlidersHorizontal];
const isOpen = (path: string, href: string) =>
  path === href || (href !== "/dashboard" && path.startsWith(`${href}/`));
export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const router = useRouter(),
    path = usePathname(),
    client = useQueryClient();
  const [open, setOpen] = useState(false),
    [error, setError] = useState("");
  const me = useQuery({
    queryKey: ["identity"],
    queryFn: () => api<Identity>("/auth/me"),
  });
  const spaces = useQuery({
    queryKey: ["workspaces"],
    queryFn: () => api<Workspace[]>("/tenants"),
    enabled: !!me.data,
  });
  const overview = useQuery({
    queryKey: ["overview", me.data?.tenant.id],
    queryFn: () => api<{ waiting: number }>("/tenants/overview"),
    enabled: !!me.data,
    refetchInterval: 30000,
  });
  const live = useLiveUpdates(me.data?.tenant.id);
  const signedOut = me.error instanceof ApiError && me.error.status === 401;
  useEffect(() => {
    if (signedOut) router.replace("/login");
  }, [signedOut, router]);
  if (!me.data)
    return me.error && !signedOut ? (
      <main className="mx-auto max-w-lg p-6 pt-24">
        <Alert>{message(me.error)}</Alert>
        <div className="mt-5 flex gap-3">
          <Button loading={me.isFetching} onClick={() => void me.refetch()}>
            Try again
          </Button>
          <Button asChild variant="outline">
            <Link href="/login">Sign in</Link>
          </Button>
        </div>
      </main>
    ) : (
      <Opening />
    );
  const app = /^\/dashboard\/(inbox$|bots\/.)/.test(path);
  const side = (
    <Side
      me={me.data}
      spaces={spaces.data}
      path={path}
      waiting={overview.data?.waiting ?? 0}
      onLeave={() => setOpen(false)}
      onSwitch={async (tenantId) => {
        try {
          await post("/tenants/switch", { tenantId });
          await client.resetQueries();
          setOpen(false);
          toast(
            `You are now in ${spaces.data?.find((s) => s.id === tenantId)?.name}.`,
          );
        } catch (e) {
          setError(message(e));
        }
      }}
      onSignOut={async () => {
        try {
          await post("/auth/logout");
          client.clear();
          router.replace("/login");
        } catch (e) {
          setError(message(e));
        }
      }}
    />
  );
  return (
    <IdentityContext.Provider value={me.data}>
      <LiveContext.Provider value={live}>
        <aside
          aria-label="Side menu"
          className="on-brand fixed inset-y-0 left-0 z-30 hidden w-64 bg-side text-on-side lg:block print:hidden"
        >
          {side}
        </aside>
        {open && <Drawer onClose={() => setOpen(false)}>{side}</Drawer>}
        <div className="flex min-h-dvh flex-col pb-16 lg:pb-0 lg:pl-64 print:p-0">
          <header className="on-brand flex h-14 items-center gap-2.5 bg-side px-4 font-display font-extrabold text-on-side lg:hidden print:hidden">
            <Mark inverse className="size-7" />
            <span className="truncate">{me.data.tenant.name}</span>
          </header>
          <main
            // A new workspace or page starts fresh and slides in softly.
            key={`${me.data.tenant.id}${path}`}
            className={cn(
              "enter",
              // The inbox and the chatbot editor scroll inside, like an app.
              app
                ? "flex h-[calc(100dvh-7.5rem)] min-w-0 flex-none flex-col lg:h-dvh"
                : "mx-auto w-full max-w-6xl flex-1 p-4 py-6 sm:p-8 lg:p-10",
            )}
          >
            {error && <Alert className="mb-5">{error}</Alert>}
            <AccountAlerts me={me.data} path={path} slim={app} />
            {children}
          </main>
        </div>
        <nav
          aria-label="Quick access"
          className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden"
        >
          {daily.map(([href, title, Icon]) => (
            <Link
              key={href}
              href={href}
              aria-current={isOpen(path, href) ? "page" : undefined}
              className={cn(
                tab,
                isOpen(path, href) ? "font-bold text-link" : "text-muted",
              )}
            >
              <span className="relative">
                <Icon aria-hidden size={21} />
                {href === "/dashboard/inbox" && !!overview.data?.waiting && (
                  <Badge
                    count={overview.data.waiting}
                    className="absolute -right-3.5 -top-2"
                  />
                )}
              </span>
              {title}
            </Link>
          ))}
          <button
            type="button"
            aria-label="Open menu"
            className={cn(tab, "cursor-pointer text-muted")}
            onClick={() => setOpen(true)}
          >
            <Menu aria-hidden size={21} />
            Menu
          </button>
        </nav>
      </LiveContext.Provider>
    </IdentityContext.Provider>
  );
}
/** Customers who wait for a person. Hidden from the name of the link. */
function Badge({
  count: waiting,
  className,
}: {
  count: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      title="Customers waiting for your team"
      className={cn(
        "enter ml-auto grid h-5 min-w-5 place-content-center rounded-full bg-accent px-1.5 text-xs font-extrabold text-on-accent",
        className,
      )}
    >
      {waiting > 99 ? "99+" : waiting}
    </span>
  );
}
const onSide = "text-on-side hover:bg-on-side/10";
const tab =
  "flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors";
/** Holds the shape of the page while the account loads. */
function Opening() {
  return (
    <div aria-busy="true">
      <span className="sr-only">Opening your workspace</span>
      <div className="flex h-14 items-center bg-side px-4 text-on-side lg:fixed lg:inset-y-0 lg:left-0 lg:h-auto lg:w-64 lg:items-start lg:p-6">
        <Mark inverse />
      </div>
      <div className="mx-auto max-w-6xl space-y-6 p-4 py-8 sm:p-8 lg:ml-64 lg:p-10">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-4 sm:grid-cols-3">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
        <Skeleton className="h-72" />
      </div>
    </div>
  );
}
function Drawer({
  onClose,
  children,
}: React.PropsWithChildren<{ onClose: () => void }>) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label="Menu"
      className="drawer on-brand"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={() => {
        if (!ref.current?.open) onClose();
      }}
      onMouseDown={(event) => event.target === ref.current && onClose()}
    >
      <button
        type="button"
        aria-label="Close menu"
        className="absolute right-2 top-3 z-10 grid size-11 cursor-pointer place-content-center rounded-xl hover:bg-on-side/10"
        onClick={onClose}
      >
        <X size={20} />
      </button>
      {children}
    </dialog>
  );
}
function Side({
  me,
  spaces,
  path,
  waiting,
  onLeave,
  onSwitch,
  onSignOut,
}: {
  me: Identity;
  spaces: Workspace[] | undefined;
  path: string;
  waiting: number;
  onLeave: () => void;
  onSwitch: (tenantId: string) => Promise<void>;
  onSignOut: () => Promise<void>;
}) {
  const id = useId(),
    [busy, setBusy] = useState(false);
  const shown = me.user.platformAdmin ? [...groups, [platform]] : groups;
  return (
    <div className="flex h-full flex-col">
      <div className="px-4 pt-5">
        <Link
          href="/dashboard"
          onClick={onLeave}
          className="flex w-fit max-w-[85%] items-center gap-2.5 px-2 font-display text-lg font-extrabold tracking-tight"
        >
          <Mark inverse className="size-7" />
          <span className="truncate">
            <BrandName />
          </span>
        </Link>
        <label htmlFor={id} className="sr-only">
          Workspace
        </label>
        <select
          id={id}
          disabled={busy}
          className="select mt-5 min-h-11 w-full truncate rounded-xl border border-on-side/25 bg-on-side/10 pl-3 pr-8 text-sm font-semibold transition-colors hover:bg-on-side/15 [--muted:currentColor]"
          value={me.tenant.id}
          onChange={(event) => {
            setBusy(true);
            void onSwitch(event.target.value).finally(() => setBusy(false));
          }}
        >
          {(spaces ?? [me.tenant]).map((space) => (
            <option key={space.id} value={space.id}>
              {space.name}
            </option>
          ))}
        </select>
      </div>
      <nav aria-label="Main" className="mt-4 flex-1 overflow-y-auto px-4 pb-4">
        {shown.map((items, index) => (
          <div
            key={items[0]![0]}
            className={cn(
              "space-y-0.5",
              index > 0 && "mt-3 border-t border-on-side/15 pt-3",
            )}
          >
            {items.map(([href, title, Icon]) => {
              const current = isOpen(path, href);
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={onLeave}
                  aria-current={current ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors lg:min-h-10",
                    current
                      ? "bg-accent font-bold text-on-accent"
                      : "hover:bg-on-side/10",
                  )}
                >
                  <Icon aria-hidden size={18} className="shrink-0" />
                  {title}
                  {href === "/dashboard/inbox" && waiting > 0 && (
                    <Badge
                      count={waiting}
                      className={current ? "bg-on-accent text-accent" : ""}
                    />
                  )}
                </Link>
              );
            })}
          </div>
        ))}
        <SupportLink className="mt-3 flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors hover:bg-on-side/10 lg:min-h-10" />
      </nav>
      <div className="flex items-center gap-1 border-t border-on-side/15 py-3 pl-6 pr-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{me.user.name}</p>
          <p className="text-xs opacity-75">{roleNames[me.role]}</p>
        </div>
        <ThemeButton className={onSide} />
        <Button
          variant="ghost"
          size="icon"
          aria-label="Sign out"
          title="Sign out"
          className={onSide}
          onClick={() => void onSignOut()}
        >
          <LogOut size={18} />
        </Button>
      </div>
    </div>
  );
}
/** Problems that stop the chatbot from answering, on every page until they are fixed. */
function AccountAlerts({
  me,
  path,
  slim,
}: {
  me: Identity;
  path: string;
  slim: boolean;
}) {
  const manager = canManage(me.role),
    { id: tenantId } = me.tenant,
    { busy, run, problem } = useAction();
  const plan = useQuery({
    queryKey: ["subscription", tenantId],
    queryFn: () => api<SubscriptionSummary>("/billing/subscription"),
    refetchInterval: 60000,
  });
  const numbers = useQuery({
    queryKey: ["connections", tenantId],
    queryFn: () => api<WhatsAppConnectionRecord[]>("/whatsapp/connections"),
    enabled: manager,
    refetchInterval: 60000,
  });
  const alerts: { text: string; href: string; link: string }[] = [];
  if (me.user.platformAdmin && !me.user.twoStepEnabledAt)
    alerts.push({
      text: "Your account controls every client. Add a second step at sign-in to protect it.",
      href: "/dashboard/security",
      link: "Turn it on",
    });
  const broken = numbers.data?.find((n) => n.status !== "ACTIVE");
  if (broken)
    alerts.push({
      text: `${broken.displayPhone} needs attention. The chatbot may not be answering on it.`,
      href: "/dashboard/whatsapp",
      link: "Fix it",
    });
  if (plan.data) {
    const { active, status, messages, limits, previousPlanName, planName } =
      plan.data;
    const upgrade = { href: "/dashboard/billing", link: "See options" };
    if (!active)
      alerts.push({
        text: `This workspace is ${status === "PAUSED" ? "paused" : "stopped"}. The chatbot and replies are off.`,
        ...upgrade,
      });
    else if (messages.remaining <= 0)
      alerts.push({
        text: "This month’s messages are finished, so the chatbot has stopped replying.",
        ...upgrade,
      });
    else if (messages.remaining <= limits.messages * 0.2)
      alerts.push({
        text: `Only ${count(messages.remaining)} messages are left this month.`,
        ...upgrade,
      });
    if (active && previousPlanName)
      alerts.push({
        text: `Your ${previousPlanName} plan ended. You are now on ${planName}.`,
        ...upgrade,
      });
  }
  const shown = alerts.filter((alert) => alert.href !== path),
    unconfirmed = !me.user.emailVerifiedAt && !slim;
  if (!shown.length && !unconfirmed) return null;
  return (
    <div className={cn("space-y-3 print:hidden", slim ? "p-3 pb-0" : "mb-6")}>
      {shown.map((alert) => (
        <Notice key={alert.text} tone="warning">
          {alert.text}{" "}
          {(manager || alert.href === "/dashboard/security") && (
            <Link
              href={alert.href}
              className="font-bold underline underline-offset-4"
            >
              {alert.link}
            </Link>
          )}
        </Notice>
      ))}
      {unconfirmed && (
        <Notice>
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <p>
              Open the email we sent to{" "}
              <b className="wrap-anywhere">{me.user.email}</b> and confirm your
              address. Then you can invite your team.
            </p>
            <Button
              variant="outline"
              size="small"
              loading={busy}
              onClick={() =>
                void run(
                  async () =>
                    (
                      await post<{ message: string }>(
                        "/auth/resend-verification",
                      )
                    ).message,
                )
              }
            >
              Send it again
            </Button>
          </div>
        </Notice>
      )}
      {problem}
    </div>
  );
}
