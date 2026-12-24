"use client";
import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { canManage, tenantSchema } from "@portalflow/shared";
import { Button, Card, Field, Input, PageHeader, Select } from "@portalflow/ui";
import { useAction } from "../../../components/parts";
import { useIdentity } from "../../../components/workspace";
import { api, post } from "../../../lib/api";
export default function Settings() {
  const me = useIdentity(),
    client = useQueryClient(),
    manager = canManage(me.role),
    details = useAction(),
    another = useAction("workspaces");
  const [name, setName] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<z.infer<typeof tenantSchema>>({
    resolver: zodResolver(tenantSchema),
    values: {
      name: me.tenant.name,
      timezone: me.tenant.timezone,
      language: me.tenant.language as "en" | "ta" | "hi",
    },
  });
  const zones = useMemo(
    () => [
      ...new Set([
        "Asia/Kolkata",
        me.tenant.timezone,
        ...Intl.supportedValuesOf("timeZone"),
      ]),
    ],
    [me.tenant.timezone],
  );
  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="text-lg font-bold">Your business</h2>
          <form
            className="mt-5 space-y-5"
            onSubmit={handleSubmit((values) =>
              details.run(async () => {
                await api("/tenants/current", {
                  method: "PATCH",
                  body: JSON.stringify(values),
                });
                await client.invalidateQueries();
                return "Workspace updated.";
              }),
            )}
          >
            <Field
              label="Workspace name"
              hint="Your team sees this name, and so do people you invite."
              error={errors.name?.message}
            >
              <Input
                maxLength={100}
                disabled={!manager}
                {...register("name")}
              />
            </Field>
            <Field
              label="Time zone"
              hint="Used for the times on every page and for counting your monthly messages."
              error={errors.timezone?.message}
            >
              <Select disabled={!manager} {...register("timezone")}>
                {zones.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone === "Asia/Kolkata"
                      ? "India (Asia/Kolkata)"
                      : zone.replaceAll("_", " ")}
                  </option>
                ))}
              </Select>
            </Field>
            {details.problem}
            {manager && (
              <Button loading={details.busy} disabled={!isDirty}>
                Save changes
              </Button>
            )}
          </form>
        </Card>
        <Card>
          <h2 className="text-lg font-bold">Another business</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            A second workspace has its own team, chatbots, number and plan. You
            switch between them at the top of the menu.
          </p>
          <form
            className="mt-5 space-y-5"
            onSubmit={async (event) => {
              event.preventDefault();
              if (
                await another.run(async () => {
                  await post("/tenants", { name });
                  return "Workspace created. Choose it at the top of the menu.";
                })
              )
                setName("");
            }}
          >
            <Field label="New workspace name">
              <Input
                required
                minLength={2}
                maxLength={100}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
            {another.problem}
            <Button variant="outline" loading={another.busy}>
              Create workspace
            </Button>
          </form>
        </Card>
      </div>
    </>
  );
}
