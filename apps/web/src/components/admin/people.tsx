"use client";
import { useState } from "react";
import { UserRound } from "lucide-react";
import {
  Button,
  Cell,
  Dialog,
  Empty,
  Field,
  Input,
  Notice,
  Row,
  Status,
  Table,
} from "@portalflow/ui";
import { post } from "../../lib/api";
import { day } from "../../lib/format";
import { Avatar } from "../avatar";
import { Listing, useList } from "../listing";
import { useAction } from "../parts";
interface Person {
  id: string;
  name: string;
  email: string;
  emailVerifiedAt: string | null;
  platformAdmin: boolean;
  twoStepEnabledAt: string | null;
  createdAt: string;
}
export function People() {
  const list = useList<Person>(["admin", "users"], "/admin/users"),
    [open, setOpen] = useState<Person | null>(null);
  return (
    <>
      <Listing
        list={list}
        label="Search people"
        placeholder="Search by name or email"
        nouns={["person", "people"]}
        empty={
          <Empty icon={<UserRound size={26} />} title="Nobody found">
            Try a part of the name or the email address.
          </Empty>
        }
      >
        {!!list.items.length && (
          <Table
            label="People"
            head={["Person", "Email address", "Two-step sign-in", "Joined", ""]}
          >
            {list.items.map((person) => (
              <Row key={person.id}>
                <Cell>
                  <div className="flex items-center gap-3">
                    <Avatar name={person.name} />
                    <div className="min-w-0">
                      <p className="font-semibold wrap-anywhere">
                        {person.name}
                      </p>
                      <p className="text-xs text-muted wrap-anywhere">
                        {person.platformAdmin ? "Super admin" : person.email}
                      </p>
                    </div>
                  </div>
                </Cell>
                <Cell label="Email address">
                  {person.emailVerifiedAt ? (
                    <Status tone="good">Confirmed</Status>
                  ) : (
                    <Status tone="plain">Not confirmed</Status>
                  )}
                </Cell>
                <Cell label="Two-step sign-in">
                  {person.twoStepEnabledAt ? (
                    <Status tone="good">On</Status>
                  ) : (
                    <Status tone={person.platformAdmin ? "warning" : "plain"}>
                      Off
                    </Status>
                  )}
                </Cell>
                <Cell label="Joined" className="whitespace-nowrap">
                  {day(person.createdAt)}
                </Cell>
                <Cell className="md:text-right">
                  {person.twoStepEnabledAt && !person.platformAdmin && (
                    <Button
                      variant="outline"
                      size="small"
                      aria-label={`Turn off two-step sign-in for ${person.name}`}
                      onClick={() => setOpen(person)}
                    >
                      Lost their phone?
                    </Button>
                  )}
                </Cell>
              </Row>
            ))}
          </Table>
        )}
      </Listing>
      {open && <TwoStepOff person={open} onClose={() => setOpen(null)} />}
    </>
  );
}
function TwoStepOff({
  person,
  onClose,
}: {
  person: Person;
  onClose: () => void;
}) {
  const { busy, run, problem } = useAction("admin");
  return (
    <Dialog title={`Turn off two-step for ${person.name}`} onClose={onClose}>
      <form
        className="space-y-5"
        onSubmit={async (event) => {
          event.preventDefault();
          const reason = String(
            new FormData(event.currentTarget).get("reason"),
          );
          if (
            await run(async () => {
              await post(`/admin/users/${person.id}/two-step-off`, { reason });
              return `${person.name} can sign in with the password alone.`;
            })
          )
            onClose();
        }}
      >
        <Notice tone="warning">
          Make sure it is really them. Call the number you know, and do not
          trust an email or a chat message alone.
        </Notice>
        <p className="text-sm leading-relaxed text-muted">
          They are signed out everywhere and get an email about this. Afterwards
          they can turn it on again with the new phone.
        </p>
        <Field
          label="Reason"
          hint="Kept in the history, for example: lost the phone, checked by a call."
        >
          <Input
            name="reason"
            minLength={3}
            maxLength={500}
            required
            autoFocus
          />
        </Field>
        {problem}
        <Button variant="destructive" className="w-full" loading={busy}>
          Turn off two-step sign-in
        </Button>
      </form>
    </Dialog>
  );
}
