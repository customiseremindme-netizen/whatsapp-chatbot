"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Alert, cn, PageHeader } from "@portalflow/ui";
import { Clients } from "../../components/admin/clients";
import { MessagePacks, Payments, Plans } from "../../components/admin/commerce";
import { History } from "../../components/admin/history";
import { Look } from "../../components/admin/look";
import { AdminOverview } from "../../components/admin/overview";
import { People } from "../../components/admin/people";
import {
  groups,
  isSection,
  sectionLink,
  type Section,
} from "../../components/admin/sections";
import { PaymentSetup, WhatsAppSetup } from "../../components/admin/setup";
import { useIdentity } from "../../components/workspace";
const screens: Record<Section, React.ComponentType> = {
  overview: AdminOverview,
  clients: Clients,
  people: People,
  payments: Payments,
  plans: Plans,
  packs: MessagePacks,
  razorpay: PaymentSetup,
  whatsapp: WhatsAppSetup,
  look: Look,
  history: History,
};
export default function Admin() {
  const me = useIdentity(),
    tab = useSearchParams().get("tab"),
    active = isSection(tab) ? tab : "overview",
    Screen = screens[active];
  if (!me.user.platformAdmin)
    return (
      <Alert>
        Platform administrator access is required. Business owner accounts do
        not have platform access.
      </Alert>
    );
  return (
    <>
      <PageHeader title="Super admin">
        Your clients, prices, payments and WhatsApp setup.
      </PageHeader>
      <Sections active={active} />
      <div key={active} className="enter">
        <Screen />
      </div>
    </>
  );
}
function Sections({ active }: { active: Section }) {
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    // On a phone the row is wider than the screen. Only the row moves, not the page.
    const current = row.current?.querySelector<HTMLElement>("[aria-current]");
    if (current)
      row.current?.scrollTo({
        left: current.offsetLeft - row.current.clientWidth / 3,
      });
  }, [active]);
  return (
    <nav
      ref={row}
      aria-label="Super admin sections"
      className="scrollbar-none relative -mx-4 mb-6 flex gap-1 overflow-x-auto border-b border-line px-4 sm:-mx-6 sm:mb-8 sm:px-6 lg:mx-0 lg:px-0"
    >
      {groups.map((group, index) => (
        <div
          key={index}
          className={cn(
            "flex gap-1",
            index > 0 && "border-l border-line/60 pl-1",
          )}
        >
          {group.map(([id, title]) => (
            <Link
              key={id}
              href={sectionLink(id)}
              scroll={false}
              aria-current={active === id ? "page" : undefined}
              className={cn(
                "-mb-px flex min-h-11 items-center whitespace-nowrap border-b-2 px-2.5 text-sm font-semibold transition-colors",
                active === id
                  ? "border-link text-link"
                  : "border-transparent text-muted hover:text-ink",
              )}
            >
              {title}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}
