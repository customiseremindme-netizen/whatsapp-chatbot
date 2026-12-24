"use client";
import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Target } from "lucide-react";
import {
  leadStatuses,
  type LeadPage,
  type LeadStatus,
} from "@portalflow/shared";
import {
  Alert,
  Button,
  Card,
  Cell,
  Empty,
  Loading,
  PageHeader,
  Row,
  Select,
  Table,
} from "@portalflow/ui";
import { Avatar } from "../../../components/avatar";
import { Chips, SearchBox, useSettled } from "../../../components/filters";
import { Pager, useAction } from "../../../components/parts";
import { useIdentity } from "../../../components/workspace";
import { api } from "../../../lib/api";
import { when } from "../../../lib/format";
import { answerLabel, leadStages } from "../../../lib/labels";
export default function Leads() {
  const me = useIdentity(),
    { busy, run, problem } = useAction("leads", "overview");
  const [page, setPage] = useState(1),
    [stage, setStage] = useState<LeadStatus | "">(""),
    [typed, setTyped] = useState("");
  const search = useSettled(typed.trim());
  const leads = useQuery({
    queryKey: ["leads", me.tenant.id, page, stage, search],
    queryFn: () =>
      api<LeadPage>(
        `/leads?page=${page}&search=${encodeURIComponent(search)}${stage ? `&status=${stage}` : ""}`,
      ),
    placeholderData: (previous) => previous,
  });
  const { data } = leads,
    stages = data?.stages ?? {},
    all = Object.values(stages).reduce((sum, amount) => sum + amount, 0);
  return (
    <>
      <PageHeader title="Leads">
        People who gave your chatbot their details. Move each one on as you talk
        to them.
      </PageHeader>
      {(problem || leads.error) && (
        <div className="mb-6">
          {problem || <Alert>{leads.error?.message}</Alert>}
        </div>
      )}
      <Card>
        {leads.isPending && <Loading label="Loading leads" />}
        {data && !all && (
          <Empty
            icon={<Target size={26} />}
            title="No leads yet"
            action={
              <Button asChild variant="outline">
                <Link href="/dashboard/bots">Open my chatbots</Link>
              </Button>
            }
          >
            The step “Save the lead” in your chatbot puts a customer and their
            answers on this page.
          </Empty>
        )}
        {all > 0 && (
          <div className="mb-6 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <Chips
              label="Stage"
              className="max-sm:-mx-5 max-sm:px-5"
              value={stage}
              options={[
                ["", "All", all] as const,
                ...leadStatuses
                  .filter((id) => stages[id] || id === stage)
                  .map((id) => [id, leadStages[id], stages[id] ?? 0] as const),
              ]}
              onChange={(id) => {
                setStage(id);
                setPage(1);
              }}
            />
            <SearchBox
              label="Search leads"
              placeholder="Search by name or number"
              className="sm:max-w-xs xl:w-64"
              value={typed}
              onChange={(value) => {
                setTyped(value);
                setPage(1);
              }}
            />
          </div>
        )}
        {all > 0 && data?.total === 0 && (
          <Empty icon={<Target size={26} />} title="Nothing here">
            {search
              ? "No lead matches your search."
              : "No lead is at this stage."}
          </Empty>
        )}
        {!!data?.items.length && (
          <Table
            label="Leads"
            head={["Customer", "What they told your chatbot", "Stage", ""]}
          >
            {data.items.map((lead) => (
              <Row key={lead.id}>
                <Cell className="md:align-top">
                  <div className="flex items-center gap-3">
                    <Avatar name={lead.contact.name} />
                    <div className="min-w-0">
                      <p className="font-semibold wrap-anywhere">
                        {lead.contact.name}
                      </p>
                      <p className="text-muted">{lead.contact.phone}</p>
                      <p className="text-xs text-muted">
                        {when(lead.createdAt, me.tenant.timezone)}
                      </p>
                    </div>
                  </div>
                </Cell>
                <Cell className="max-w-md md:align-top">
                  <dl className="space-y-1.5">
                    {Object.entries(lead.values)
                      // The name and the number are already in the first column.
                      .filter(
                        ([, value]) =>
                          value !== lead.contact.name &&
                          value !== lead.contact.phone,
                      )
                      .map(([name, value]) => (
                        <div key={name}>
                          <dt className="inline text-muted">
                            {answerLabel(name)}:{" "}
                          </dt>
                          <dd className="inline font-medium wrap-anywhere">
                            {String(value)}
                          </dd>
                        </div>
                      ))}
                  </dl>
                </Cell>
                <Cell className="md:align-top">
                  <Select
                    aria-label={`Lead stage for ${lead.contact.name}`}
                    className="md:min-w-40"
                    value={lead.status}
                    disabled={me.role === "VIEWER" || busy}
                    onChange={(event) => {
                      const status = event.target.value as LeadStatus;
                      void run(async () => {
                        await api(`/leads/${lead.id}`, {
                          method: "PATCH",
                          body: JSON.stringify({ status }),
                        });
                        return `${lead.contact.name} is now at “${leadStages[status]}”.`;
                      });
                    }}
                  >
                    {leadStatuses.map((id) => (
                      <option key={id} value={id}>
                        {leadStages[id]}
                      </option>
                    ))}
                  </Select>
                </Cell>
                <Cell className="md:text-right md:align-top">
                  <Button asChild variant="outline" size="small">
                    <Link href={`/dashboard/inbox?chat=${lead.conversationId}`}>
                      Open chat
                    </Link>
                  </Button>
                </Cell>
              </Row>
            ))}
          </Table>
        )}
        {data && data.total > data.limit && (
          <div className="mt-6">
            <Pager
              page={page}
              setPage={setPage}
              hasNext={page * data.limit < data.total}
            />
          </div>
        )}
      </Card>
    </>
  );
}
