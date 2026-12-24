"use client";
import { useState } from "react";
import Link from "next/link";
import { ContactRound, Plus } from "lucide-react";
import type { ContactRecord } from "@portalflow/shared";
import {
  Button,
  Cell,
  Dialog,
  Empty,
  PageHeader,
  Row,
  Status,
  Table,
} from "@portalflow/ui";
import { Avatar } from "../../../components/avatar";
import { ContactForm } from "../../../components/contact-form";
import { Listing, useList } from "../../../components/listing";
import { Upgrade, usePlan } from "../../../components/upgrade";
import { useIdentity } from "../../../components/workspace";
export default function Contacts() {
  const me = useIdentity(),
    writable = me.role !== "VIEWER",
    list = useList<ContactRecord>(["contacts", me.tenant.id], "/contacts"),
    { full } = usePlan();
  const [open, setOpen] = useState<ContactRecord | "new" | "full" | null>(null);
  const add = writable && (
    <Button onClick={() => setOpen(full("contacts") ? "full" : "new")}>
      <Plus aria-hidden size={18} />
      Add contact
    </Button>
  );
  return (
    <>
      <PageHeader title="Contacts" action={add}>
        Everyone who writes to your number is added here by itself.
      </PageHeader>
      <Listing
        list={list}
        label="Search contacts"
        placeholder="Search by name, number or email"
        nouns={["contact", "contacts"]}
        empty={
          list.search ? (
            <Empty icon={<ContactRound size={26} />} title="Nobody found">
              Try another name, or a part of the number.
            </Empty>
          ) : (
            <Empty icon={<ContactRound size={26} />} title="No contacts yet">
              They appear when customers write to you. You can also add someone
              yourself.
            </Empty>
          )
        }
      >
        {!!list.items.length && (
          <Table label="Contacts" head={["Contact", "Tags", "Offers", ""]}>
            {list.items.map((contact) => (
              <Row key={contact.id}>
                <Cell>
                  <div className="flex items-center gap-3">
                    <Avatar name={contact.name} />
                    <div className="min-w-0">
                      <p className="font-semibold wrap-anywhere">
                        {contact.name}
                      </p>
                      <p className="text-muted">
                        {contact.name === contact.phone
                          ? "No name yet"
                          : contact.phone}
                      </p>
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
      </Listing>
      {open === "full" && (
        <Dialog title="Room for more contacts" onClose={() => setOpen(null)}>
          <Upgrade limit="contacts" />
        </Dialog>
      )}
      {open && open !== "full" && (
        <ContactForm
          contact={open === "new" ? null : open}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}
