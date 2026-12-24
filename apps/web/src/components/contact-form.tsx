"use client";
import { useState } from "react";
import type { ContactRecord } from "@portalflow/shared";
import {
  Button,
  Choice,
  Dialog,
  Field,
  Input,
  Textarea,
  useConfirm,
} from "@portalflow/ui";
import { api, post } from "../lib/api";
import { fullNumber } from "../lib/format";
import { useAction } from "./parts";
type Consent = "unknown" | "yes" | "no";
const consentOf = (contact: ContactRecord | null): Consent =>
  contact?.optedOutAt ? "no" : contact?.optedInAt ? "yes" : "unknown";
/** Adds a person or changes one, with everything about them in one window. */
export function ContactForm({
  contact,
  onClose,
}: {
  contact: ContactRecord | null;
  onClose: () => void;
}) {
  const confirm = useConfirm(),
    { busy, run, problem } = useAction(
      "contacts",
      "conversation",
      "inbox",
      "leads",
      "subscription",
    );
  const before = consentOf(contact),
    [consent, setConsent] = useState<Consent>(before);
  return (
    <Dialog
      wide
      title={contact ? contact.name : "Add a contact"}
      onClose={onClose}
    >
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget),
            text = (name: string) => String(form.get(name) ?? "").trim();
          const saved = await run(async () => {
            const data = {
              name: text("name"),
              company: text("company"),
              notes: text("notes"),
              tags: text("tags")
                .split(",")
                .map((tag) => tag.trim())
                .filter(Boolean),
            };
            const { id } = contact
              ? await api<ContactRecord>(`/contacts/${contact.id}`, {
                  method: "PATCH",
                  body: JSON.stringify({
                    ...data,
                    email: text("email") || null,
                  }),
                })
              : await post<ContactRecord>("/contacts", {
                  ...data,
                  email: text("email") || undefined,
                  phone: fullNumber(text("phone")),
                });
            if (consent !== before && consent !== "unknown")
              await post(`/contacts/${id}/consent`, {
                optedIn: consent === "yes",
                source:
                  consent === "yes" ? text("source") : "Asked for no messages",
              });
            return contact ? "Contact saved." : `${data.name} is added.`;
          });
          if (saved) onClose();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name">
            <Input
              name="name"
              required
              maxLength={100}
              autoFocus={!contact}
              defaultValue={contact?.name}
            />
          </Field>
          <Field
            label="Phone number"
            hint={
              contact
                ? "The number stays. Add a new contact for another number."
                : "Numbers from outside India need the country code, for example +65."
            }
          >
            <Input
              name="phone"
              type="tel"
              required
              disabled={!!contact}
              placeholder="98765 43210"
              defaultValue={contact?.phone}
            />
          </Field>
          <Field label="Email">
            <Input
              name="email"
              type="email"
              defaultValue={contact?.email ?? ""}
            />
          </Field>
          <Field label="Company">
            <Input
              name="company"
              maxLength={100}
              defaultValue={contact?.company ?? ""}
            />
          </Field>
          <Field
            label="Tags"
            hint="Separate them with commas."
            className="sm:col-span-2"
          >
            <Input
              name="tags"
              placeholder="Regular customer, Wholesale"
              defaultValue={contact?.tags.join(", ")}
            />
          </Field>
          <Field label="Notes" className="sm:col-span-2">
            <Textarea
              name="notes"
              maxLength={4000}
              className="min-h-20"
              defaultValue={contact?.notes}
            />
          </Field>
        </div>
        <fieldset className="mt-6">
          <legend className="text-sm font-semibold">
            May you send this person offers on WhatsApp?
          </legend>
          <div className="mt-3 space-y-2.5">
            {before === "unknown" && (
              <Choice
                name="consent"
                title="I have not asked yet"
                checked={consent === "unknown"}
                onChange={() => setConsent("unknown")}
              >
                You can still answer when they write to you.
              </Choice>
            )}
            <Choice
              name="consent"
              title="Yes, they agreed"
              checked={consent === "yes"}
              onChange={() => setConsent("yes")}
            >
              WhatsApp allows offers only to people who said yes.
            </Choice>
            {consent === "yes" && before !== "yes" && (
              <Field
                label="How did they agree?"
                hint="Keep this as proof."
                className="enter pb-1 pl-9"
              >
                <Input
                  name="source"
                  required
                  minLength={3}
                  maxLength={300}
                  placeholder="Ticked the box on our order form"
                />
              </Field>
            )}
            <Choice
              name="consent"
              title="No more messages"
              checked={consent === "no"}
              onChange={() => setConsent("no")}
            >
              The chatbot and your team cannot write to this person any more.
            </Choice>
          </div>
        </fieldset>
        {problem && <div className="mt-5">{problem}</div>}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button loading={busy}>Save contact</Button>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          {contact && (
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              className="text-bad sm:ml-auto"
              onClick={async () => {
                if (
                  await confirm({
                    title: `Remove ${contact.name}?`,
                    text: "Their chat and leads leave your lists, and nothing more is sent to this number. You cannot add the same number again.",
                    action: "Remove contact",
                    danger: true,
                  })
                )
                  if (
                    await run(async () => {
                      await api(`/contacts/${contact.id}`, {
                        method: "DELETE",
                      });
                      return `${contact.name} is removed.`;
                    })
                  )
                    onClose();
              }}
            >
              Remove contact
            </Button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
