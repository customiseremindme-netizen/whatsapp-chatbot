"use client";
import { useState } from "react";
import { Button, Card } from "@portalflow/ui";
import { post } from "../../lib/api";
import { PasswordField } from "../auth-frame";
import { useAction } from "../parts";
export function ChangePassword() {
  const { busy, run, problem } = useAction("sessions"),
    [current, setCurrent] = useState(""),
    [password, setPassword] = useState("");
  return (
    <Card>
      <h2 className="text-lg font-bold">Password</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted">
        A new password signs out your other devices.
      </p>
      <form
        className="mt-5 max-w-sm space-y-5"
        onSubmit={async (event) => {
          event.preventDefault();
          if (
            await run(async () => {
              await post("/auth/password", {
                currentPassword: current,
                password,
              });
              return "Your password is changed.";
            })
          ) {
            setCurrent("");
            setPassword("");
          }
        }}
      >
        <PasswordField
          label="Current password"
          required
          value={current}
          onChange={(event) => setCurrent(event.target.value)}
        />
        <PasswordField
          label="New password"
          fresh
          required
          minLength={12}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        {problem}
        <Button variant="outline" loading={busy}>
          Change password
        </Button>
      </form>
    </Card>
  );
}
