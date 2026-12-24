"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  canChangeMember,
  canManage,
  type Member,
  type Role,
} from "@portalflow/shared";
import {
  Alert,
  Button,
  Card,
  Cell,
  Field,
  Input,
  Loading,
  PageHeader,
  Row,
  Select,
  Table,
  useConfirm,
} from "@portalflow/ui";
import { Avatar } from "../../../components/avatar";
import { useAction } from "../../../components/parts";
import { Upgrade, usePlan } from "../../../components/upgrade";
import { useIdentity } from "../../../components/workspace";
import { api, post } from "../../../lib/api";
import { plural } from "../../../lib/format";
import { roleNames, roleNotes } from "../../../lib/labels";
export default function Team() {
  const me = useIdentity(),
    manager = canManage(me.role),
    confirm = useConfirm(),
    invite = useAction("subscription", "overview"),
    change = useAction("members", "subscription");
  const [email, setEmail] = useState(""),
    [role, setRole] = useState<Role>("AGENT");
  const members = useQuery({
    queryKey: ["members", me.tenant.id],
    queryFn: () => api<Member[]>("/tenants/members"),
  });
  const roles: Role[] = [
    "AGENT",
    "MANAGER",
    ...(me.role === "OWNER" ? (["ADMIN"] as const) : []),
    "VIEWER",
  ];
  const { plan, full, loading } = usePlan(),
    waiting = plan?.usage.invitations ?? 0;
  return (
    <>
      <PageHeader title="Your team">
        Give people their own sign-in, so nobody has to share a password.
      </PageHeader>
      {(change.problem || members.error) && (
        <div className="mb-6">
          {change.problem || <Alert>{members.error?.message}</Alert>}
        </div>
      )}
      {manager && (
        <Card className="mb-6">
          <h2 className="text-lg font-bold">Invite someone</h2>
          {plan && (
            <p className="mb-5 mt-1 text-sm text-muted">
              {plural(plan.usage.members, "person is", "people are")} in your
              team
              {waiting > 0 &&
                `, and ${plural(waiting, "invitation waits", "invitations wait")} for an answer`}
              .
              {!full("members") &&
                ` Your plan has room for ${plan.limits.members}.`}
            </p>
          )}
          {loading ? (
            <Loading label="Loading your plan" rows={1} />
          ) : full("members") ? (
            <Upgrade limit="members" />
          ) : (
            <>
              <form
                className="grid gap-4 md:grid-cols-[1fr_14rem_auto] md:items-start"
                onSubmit={async (event) => {
                  event.preventDefault();
                  if (
                    await invite.run(async () => {
                      await post("/tenants/invitations", { email, role });
                      return `The invitation is on its way to ${email}.`;
                    })
                  )
                    setEmail("");
                }}
              >
                <Field label="Email address">
                  <Input
                    type="email"
                    required
                    maxLength={254}
                    placeholder="name@business.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </Field>
                <Field label="Role" hint={roleNotes[role]}>
                  <Select
                    value={role}
                    onChange={(event) => setRole(event.target.value as Role)}
                  >
                    {roles.map((name) => (
                      <option key={name} value={name}>
                        {roleNames[name]}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Button
                  className="md:mt-[1.65rem]"
                  loading={invite.busy}
                  disabled={!me.user.emailVerifiedAt}
                >
                  Send invitation
                </Button>
              </form>
              {!me.user.emailVerifiedAt && (
                <p className="mt-4 text-sm text-warn">
                  Confirm your own email address first. Then you can invite
                  people.
                </p>
              )}
              {invite.problem && <div className="mt-4">{invite.problem}</div>}
            </>
          )}
        </Card>
      )}
      <Card>
        {members.isPending && <Loading label="Loading your team" rows={2} />}
        {members.data && (
          <Table label="Team members" head={["Name", "Role", ""]}>
            {members.data.map((member) => {
              const editable = canChangeMember(me.role, member.role);
              return (
                <Row key={member.id}>
                  <Cell>
                    <div className="flex items-center gap-3">
                      <Avatar name={member.user.name} />
                      <div className="min-w-0">
                        <p className="font-semibold">
                          {member.user.name}
                          {member.user.id === me.user.id && (
                            <span className="font-normal text-muted">
                              {" "}
                              (you)
                            </span>
                          )}
                        </p>
                        <p className="text-muted wrap-anywhere">
                          {member.user.email}
                        </p>
                      </div>
                    </div>
                  </Cell>
                  <Cell>
                    {editable ? (
                      <Select
                        aria-label={`Role for ${member.user.email}`}
                        className="md:max-w-52"
                        value={member.role}
                        disabled={change.busy}
                        onChange={(event) => {
                          const next = event.target.value;
                          void change.run(async () => {
                            await api(`/tenants/members/${member.id}`, {
                              method: "PATCH",
                              body: JSON.stringify({ role: next }),
                            });
                            return `${member.user.name}: ${roleNames[next]}.`;
                          });
                        }}
                      >
                        {roles.map((name) => (
                          <option key={name} value={name}>
                            {roleNames[name]}
                          </option>
                        ))}
                      </Select>
                    ) : (
                      roleNames[member.role]
                    )}
                  </Cell>
                  <Cell className="md:text-right">
                    {editable && (
                      <Button
                        variant="outline"
                        size="small"
                        disabled={change.busy}
                        aria-label={`Remove ${member.user.name}`}
                        onClick={async () => {
                          if (
                            await confirm({
                              title: `Remove ${member.user.name}?`,
                              text: `They can no longer open ${me.tenant.name}. Their messages and notes stay.`,
                              action: `Remove ${member.user.name.split(" ")[0]}`,
                              danger: true,
                            })
                          )
                            await change.run(async () => {
                              await api(`/tenants/members/${member.id}`, {
                                method: "DELETE",
                              });
                              return `${member.user.name} is no longer in your team.`;
                            });
                        }}
                      >
                        Remove
                      </Button>
                    )}
                  </Cell>
                </Row>
              );
            })}
          </Table>
        )}
      </Card>
      {manager && (
        <section className="mt-6 px-1">
          <h2 className="text-sm font-bold">What each role can do</h2>
          <dl className="mt-3 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
            {roles.map((name) => (
              <div key={name}>
                <dt className="font-semibold">{roleNames[name]}</dt>
                <dd className="text-muted">{roleNotes[name]}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </>
  );
}
