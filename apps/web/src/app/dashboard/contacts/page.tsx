"use client";
import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ContactRound, Plus } from "lucide-react";
import type { ContactRecord, PageResult } from "@portalflow/shared";
import {
  Alert,
  Button,
  Card,
  Cell,
  Empty,
  Loading,
  PageHeader,
  Row,
  Status,
  Table,
} from "@portalflow/ui";
import { Avatar } from "../../../components/avatar";
import { ContactForm } from "../../../components/contact-form";
import { SearchBox, useSettled } from "../../../components/filters";
import { Pager } from "../../../components/parts";
import { useIdentity } from "../../../components/workspace";
import { api } from "../../../lib/api";
import { count } from "../../../lib/format";
export default function Contacts() {
  const me = useIdentity(),
    writable = me.role !== "VIEWER";
  const [page, setPage] = useState(1),
    [typed, setTyped] = useState(""),
    [open, setOpen] = useState<ContactRecord | "new" | null>(null);
  const search = useSettled(typed.trim());
  const contacts = useQuery({
    queryKey: ["contacts", me.tenant.id, page, search],
    queryFn: () =>
      api<PageResult<ContactRecord>>(
        `/contacts?page=${page}&search=${encodeURIComponent(search)}`,
      ),
    placeholderData: (previous) => previous,
  });
  const { data } = contacts;
  const add = writable && (
    <Button onClick={() => setOpen("new")}>
      <Plus aria-hidden size={18} />
      Add contact
    </Button>
  );
  return (
    <>
      <PageHeader title="Contacts" action={add}>
        Everyone who writes to your number is added here by itself.
      </PageHeader>
      {contacts.error && (
        <Alert className="mb-6">{contacts.error.message}</Alert>
      )}
      <Card>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <SearchBox
            label="Search contacts"
            placeholder="Search by name, number or email"
            className="w-full sm:max-w-sm"
            value={typed}
            onChange={(value) => {
              setTyped(value);
              setPage(1);
            }}
          />
          {data && (
            <p className="text-sm text-muted">
              {count(data.total)} {data.total === 1 ? "contact" : "contacts"}
            </p>
          )}
        </div>
        {contacts.isPending && <Loading label="Loading contacts" />}
        {data?.total === 0 &&
          (search ? (
            <Empty icon={<ContactRound size={26} />} title="Nobody found">
              Try another name, or a part of the number.
            </Empty>
          ) : (
            <Empty
              icon={<ContactRound size={26} />}
              title="No contacts yet"
              action={add}
            >
              They appear when customers write to you. You can also add someone
              yourself.
            </Empty>
          ))}
        {!!data?.items.length && (
          <Table label="Contacts" head={["Contact", "Tags", "Offers", ""]}>
            {data.items.map((contact) => (
              <Row key={contact.id}>
                <Cell>
                  <div className="flex items-center gap-3">
                    <Avatar name={contact.name} />
                    <div className="min-w-0">
                      <p className="font-semibold wrap-anywhere">
                        {contact.name}
                      </p>
                      <p className="text-muted">{contact.phone}</p>
                    </div>
                  </div>
                </Cell>
                <Cell
                  label="Tags"
                  className={contact.tags.length ? "" : "max-md:hidden"}
                >
                  <div className="flex flex-wrap gap-1.5">
                    {contact.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-tint px-2.5 py-1 text-xs font-semibold text-link"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </Cell>
                <Cell label="Offers">
                  {contact.optedOutAt ? (
                    <Status tone="bad">No more messages</Status>
                  ) : contact.optedInAt ? (
                    <Status tone="good">Agreed</Status>
                  ) : (
                    <Status tone="plain">Not asked</Status>
                  )}
                </Cell>
                <Cell>
                  <div className="flex gap-2 md:justify-end">
                    {contact.conversation && (
                      <Button asChild variant="outline" size="small">
                        <Link
                          href={`/dashboard/inbox?chat=${contact.conversation.id}`}
                        >
                          Open chat
                        </Link>
                      </Button>
                    )}
                    {writable && (
                      <Button
                        variant="outline"
                        size="small"
                        aria-label={`Edit ${contact.name}`}
                        onClick={() => setOpen(contact)}
                      >
                        Edit
                      </Button>
                    )}
                  </div>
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
      {open && (
        <ContactForm
          contact={open === "new" ? null : open}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}
