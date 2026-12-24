"use client";
import { useState } from "react";
import { History as HistoryIcon } from "lucide-react";
import { Cell, Empty, Row, Table } from "@portalflow/ui";
import { count, rupees, time } from "../../lib/format";
import { actionName, answerLabel } from "../../lib/labels";
import { Chips } from "../filters";
import { Listing, useList } from "../listing";
import { useIdentity } from "../workspace";
interface Entry {
  id: string;
  action: string;
  actorName: string | null;
  subject: string | null;
  createdAt: string;
  details: Record<string, unknown>;
}
const topics = [
  ["all", "Everything"],
  ["clients", "Clients"],
  ["access", "Plans and payments of clients"],
  ["prices", "Prices"],
  ["setup", "Setup"],
  ["people", "Sign-in"],
] as const;
/** "monthlyPaise" and 99900 become "Monthly price" and "₹999". */
function detail([name, value]: [string, unknown]) {
  const money = name.endsWith("Paise");
  const label = answerLabel(
    name
      .replace(/Paise$/, "")
      .replaceAll(/([A-Z])/g, " $1")
      .toLowerCase(),
  );
  return {
    label: money ? `${label} (₹)` : label,
    text:
      typeof value === "number"
        ? money
          ? rupees(value)
          : count(value)
        : typeof value === "boolean"
          ? value
            ? "Yes"
            : "No"
          : typeof value === "string"
            ? value || "Empty"
            : JSON.stringify(value),
  };
}
export function History() {
  const me = useIdentity(),
    [about, setAbout] = useState<(typeof topics)[number][0]>("all");
  const list = useList<Entry>(
    ["admin", "history"],
    "/admin/audit-logs",
    about === "all" ? "" : `&about=${about}`,
  );
  return (
    <Listing
      list={list}
      label="Search the history"
      placeholder="Search by client or person"
      nouns={["entry", "entries"]}
      filters={
        <Chips
          label="What to show"
          options={topics}
          value={about}
          onChange={(topic) => {
            setAbout(topic);
            list.setPage(1);
          }}
        />
      }
      empty={
        <Empty icon={<HistoryIcon size={26} />} title="Nothing here yet">
          Every change that a super admin makes is written down here, with the
          name and the time.
        </Empty>
      }
    >
      {!!list.items.length && (
        <Table label="History" head={["What", "By", "When"]}>
          {list.items.map((entry) => {
            const { reason, ...rest } = entry.details,
              more = Object.entries(rest).filter(
                ([name]) => !/(Id|evision)$/.test(name),
              );
            return (
              <Row key={entry.id}>
                <Cell className="md:align-top">
                  <p className="font-semibold">
                    {actionName(entry.action)}
                    {entry.subject && (
                      <span className="font-normal wrap-anywhere">
                        {" "}
                        · {entry.subject}
                      </span>
                    )}
                  </p>
                  {typeof reason === "string" && (
                    <p className="mt-0.5 text-muted wrap-anywhere">{reason}</p>
                  )}
                  {!!more.length && (
                    <details className="mt-1">
                      <summary className="w-fit cursor-pointer text-xs font-semibold text-link">
                        Details
                      </summary>
                      <dl className="mt-2 grid max-w-xl grid-cols-[auto_1fr] gap-x-5 gap-y-1 rounded-xl bg-page p-4 text-xs">
                        {more.map(detail).map(({ label, text }) => (
                          <div key={label} className="contents">
                            <dt className="text-muted">{label}</dt>
                            <dd className="wrap-anywhere">{text}</dd>
                          </div>
                        ))}
                      </dl>
                    </details>
                  )}
                </Cell>
                <Cell label="By" className="md:align-top">
                  {entry.actorName ?? "Someone who left"}
                </Cell>
                <Cell
                  label="When"
                  className="whitespace-nowrap text-muted md:align-top"
                >
                  <time dateTime={entry.createdAt}>
                    {time(entry.createdAt, me.tenant.timezone)}
                  </time>
                </Cell>
              </Row>
            );
          })}
        </Table>
      )}
    </Listing>
  );
}
