"use client";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Input, Card, Alert } from "@portalflow/ui";
import {
  PlanRecord,
  PlatformConfiguration,
  PageResult,
} from "@portalflow/shared";
import {
  AddClient,
  ClientCard,
  type Business,
} from "../../components/admin/clients";
import {
  MessagePacks,
  PaymentList,
  PlanForm,
  type AdminPayment,
} from "../../components/admin/commerce";
import {
  PaymentSetup,
  SetupOverview,
  WhatsAppSetup,
  type AdminTab,
} from "../../components/admin/setup";
import { Pager } from "../../components/parts";
import { useIdentity } from "../../components/workspace";
import { useBranding } from "../../components/branding";
import { api, post } from "../../lib/api";
type User = { id: string; name: string; email: string; platformAdmin: boolean };
type Audit = {
  id: string;
  action: string;
  actorId: string;
  resourceId: string;
  createdAt: string;
  details: unknown;
};
const tabs: AdminTab[] = [
  "Overview",
  "Businesses",
  "Payments",
  "Plans",
  "Message packs",
  "Payment setup",
  "WhatsApp setup",
  "Users",
  "Configuration",
  "Audit logs",
];
const totals: Record<string, string> = {
  tenants: "Workspaces",
  suspended: "Suspended",
  users: "Users",
  contacts: "Contacts",
  messages: "Messages",
  flows: "Chatbots",
  pendingInbound: "Messages waiting",
  failedMessages: "Messages failed",
  pendingEmails: "Emails waiting",
};
export default function Admin() {
  const me = useIdentity(),
    client = useQueryClient();
  const [tab, setTab] = useState<AdminTab>("Overview"),
    [search, setSearch] = useState(""),
    [draftSearch, setDraftSearch] = useState(""),
    [page, setPage] = useState(1),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const enabled = me.user.platformAdmin,
    query = `?page=${page}&limit=20&search=${encodeURIComponent(search)}`;
  const overview = useQuery({
    queryKey: ["admin", "overview"],
    queryFn: () => api<Record<string, number>>("/admin/overview"),
    enabled: enabled && tab === "Overview",
  });
  const businesses = useQuery({
    queryKey: ["admin", "businesses", page, search],
    queryFn: () => api<PageResult<Business>>("/admin/tenants" + query),
    enabled: enabled && tab === "Businesses",
  });
  const users = useQuery({
    queryKey: ["admin", "users", page, search],
    queryFn: () => api<PageResult<User>>("/admin/users" + query),
    enabled: enabled && tab === "Users",
  });
  const payments = useQuery({
    queryKey: ["admin", "payments", page, search],
    queryFn: () => api<PageResult<AdminPayment>>("/admin/payments" + query),
    enabled: enabled && tab === "Payments",
  });
  const plans = useQuery({
    queryKey: ["admin", "plans"],
    queryFn: () => api<PlanRecord[]>("/admin/plans"),
    enabled: enabled && tab === "Plans",
  });
  const audits = useQuery({
    queryKey: ["admin", "audits", page, search],
    queryFn: () => api<PageResult<Audit>>("/admin/audit-logs" + query),
    enabled: enabled && tab === "Audit logs",
  });
  const branding = useBranding();
  async function mutate(fn: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
      await client.invalidateQueries({ queryKey: ["admin"] });
      await client.invalidateQueries({ queryKey: ["branding"] });
      setNotice(message);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Update failed");
    } finally {
      setBusy(false);
    }
  }
  if (!enabled)
    return (
      <Alert>
        Platform administrator access is required. Business owner accounts do
        not have platform access.
      </Alert>
    );
  function open(next: AdminTab) {
    setTab(next);
    setPage(1);
    setSearch("");
    setDraftSearch("");
    setError("");
    setNotice("");
  }
  const result =
    tab === "Businesses"
      ? businesses
      : tab === "Payments"
        ? payments
        : tab === "Users"
          ? users
          : tab === "Audit logs"
            ? audits
            : null;
  const queryError =
    tab === "Overview"
      ? overview.error
      : tab === "Plans"
        ? plans.error
        : tab === "Configuration"
          ? branding.error
          : result?.error;
  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
          Platform management
        </p>
        <h1 className="mt-2 text-3xl font-bold">Administration</h1>
        <p className="mt-2 text-slate-500">
          Run your clients, prices, payments and WhatsApp numbers from here.
          Every change is recorded in the audit log.
        </p>
      </div>
      <nav
        aria-label="Administration sections"
        className="flex flex-wrap gap-2"
      >
        {tabs.map((item) => (
          <Button
            key={item}
            variant={tab === item ? "default" : "outline"}
            aria-pressed={tab === item}
            onClick={() => open(item)}
          >
            {item}
          </Button>
        ))}
      </nav>
      {error && <Alert>{error}</Alert>}
      {notice && (
        <p role="status" className="text-green-700">
          {notice}
        </p>
      )}
      {queryError && <Alert>{queryError.message}</Alert>}
      {tab === "Overview" && (
        <>
          <SetupOverview open={open} />
          {overview.isPending ? (
            <p role="status">Loading platform totals…</p>
          ) : (
            <Card>
              <h2 className="mb-4 text-lg font-semibold">Totals</h2>
              <dl className="grid grid-cols-2 gap-5 sm:grid-cols-5">
                {Object.entries(overview.data ?? {}).map(([name, value]) => (
                  <div key={name}>
                    <dt className="text-sm text-slate-500">
                      {totals[name] ?? name}
                    </dt>
                    <dd className="mt-1 text-xl font-semibold">
                      {value.toLocaleString("en-IN")}
                    </dd>
                  </div>
                ))}
              </dl>
            </Card>
          )}
        </>
      )}
      {tab === "Businesses" && <AddClient />}
      {tab === "Payment setup" && <PaymentSetup />}
      {tab === "WhatsApp setup" && <WhatsAppSetup />}
      {tab === "Message packs" && <MessagePacks />}
      {result && (
        <>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              setSearch(draftSearch);
              setPage(1);
            }}
          >
            <Input
              aria-label={`Search ${tab.toLowerCase()}`}
              value={draftSearch}
              onChange={(e) => setDraftSearch(e.target.value)}
              maxLength={100}
            />
            <Button>Search</Button>
          </form>
          {result.isPending && <p role="status">Loading records…</p>}
          {result.data?.total === 0 && <Card>No matching records.</Card>}
          {tab === "Businesses" &&
            businesses.data?.items.map((business) => (
              <ClientCard key={business.id} business={business} />
            ))}
          {tab === "Payments" && payments.data && (
            <PaymentList data={payments.data} />
          )}
          {tab === "Users" &&
            users.data?.items.map((user) => (
              <Card key={user.id}>
                <h2 className="font-semibold">{user.name}</h2>
                <p>{user.email}</p>
                <p className="text-sm text-slate-500">
                  {user.platformAdmin
                    ? "Platform administrator"
                    : "Workspace user"}
                </p>
              </Card>
            ))}
          {tab === "Audit logs" &&
            audits.data?.items.map((audit) => (
              <Card key={audit.id}>
                <h2 className="font-semibold">{audit.action}</h2>
                <p className="break-all text-xs text-slate-500">
                  {new Date(audit.createdAt).toLocaleString("en-IN", {
                    timeZone: me.tenant.timezone,
                  })}{" "}
                  · Actor {audit.actorId} · Resource {audit.resourceId}
                </p>
                <pre className="mt-2 overflow-auto whitespace-pre-wrap text-xs">
                  {JSON.stringify(audit.details, null, 2)}
                </pre>
              </Card>
            ))}
          <Pager
            page={page}
            setPage={setPage}
            hasNext={!!result.data && page * 20 < result.data.total}
          />
        </>
      )}
      {tab === "Plans" && (
        <>
          <Card>
            <h2 className="font-semibold">Plans your clients can buy</h2>
            <p className="mt-2 text-sm text-slate-500">
              A new price or limit applies to new purchases. Clients who already
              pay keep the price and limits they bought. Archive a plan to stop
              selling it. A plan that costs ₹0 is hidden from clients, unless it
              is the free plan for every new client.
            </p>
          </Card>
          {plans.isPending && <p role="status">Loading plans…</p>}
          <PlanForm
            key="new"
            busy={busy}
            save={(values) =>
              mutate(() => post("/admin/plans", values), "Plan created.")
            }
          />
          {plans.data?.map((plan) => (
            <PlanForm
              key={`${plan.id}:${plan.revision}`}
              plan={plan}
              busy={busy}
              save={(values) =>
                mutate(
                  () =>
                    api(`/admin/plans/${plan.id}`, {
                      method: "PATCH",
                      body: JSON.stringify({
                        ...values,
                        revision: plan.revision,
                      }),
                    }),
                  "Plan saved.",
                )
              }
            />
          ))}
        </>
      )}
      {tab === "Configuration" && branding.data && (
        <ConfigurationForm
          key={branding.data.revision}
          value={branding.data}
          busy={busy}
          save={(value) =>
            mutate(
              () =>
                api("/admin/configuration", {
                  method: "PATCH",
                  body: JSON.stringify(value),
                }),
              "Brand configuration saved.",
            )
          }
        />
      )}
    </div>
  );
}
function ConfigurationForm({
  value,
  busy,
  save,
}: {
  value: PlatformConfiguration;
  busy: boolean;
  save: (value: PlatformConfiguration) => Promise<void>;
}) {
  return (
    <Card>
      <h2 className="mb-4 text-lg font-semibold">Brand and support</h2>
      <form
        className="max-w-xl space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          void save({
            brandName: String(form.get("brandName")),
            primaryColor: String(form.get("primaryColor")),
            supportEmail: String(form.get("supportEmail")),
            revision: value.revision,
          });
        }}
      >
        <label className="block">
          Product name
          <Input
            name="brandName"
            defaultValue={value.brandName}
            required
            maxLength={60}
          />
        </label>
        <label className="block">
          Primary colour
          <Input
            name="primaryColor"
            type="color"
            defaultValue={value.primaryColor}
            required
          />
        </label>
        <label className="block">
          Support email
          <Input
            name="supportEmail"
            type="email"
            defaultValue={value.supportEmail}
            required
          />
        </label>
        <p className="text-sm text-slate-500">
          Updates the navigation name, primary blue accent, and support link.
          Email sender settings and legal content require separate setup.
        </p>
        <Button disabled={busy}>Save configuration</Button>
      </form>
    </Card>
  );
}
