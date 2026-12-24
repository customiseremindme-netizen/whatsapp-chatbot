"use client";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import {
  defaultConfiguration,
  type PlatformConfiguration,
} from "@portalflow/shared";
import { Alert, Button, Card, cn, Field, Input, Loading } from "@portalflow/ui";
import { api } from "../../lib/api";
import { Mark, useBranding } from "../branding";
import { useAction } from "../parts";
type Colours = Pick<PlatformConfiguration, "primaryColor" | "accentColor">;
const pairs: (Colours & { name: string })[] = [
  {
    name: "Blue and lime",
    primaryColor: defaultConfiguration.primaryColor,
    accentColor: defaultConfiguration.accentColor,
  },
  { name: "Forest and amber", primaryColor: "#14532D", accentColor: "#FBBF24" },
  { name: "Violet and mint", primaryColor: "#5B21B6", accentColor: "#6EE7B7" },
  { name: "Teal and coral", primaryColor: "#0F5C58", accentColor: "#FF9A76" },
  { name: "Wine and peach", primaryColor: "#7A1F3D", accentColor: "#FFC48C" },
  { name: "Black and yellow", primaryColor: "#23262F", accentColor: "#FACC15" },
];
const same = (one: Colours, two: Colours) =>
  one.primaryColor.toUpperCase() === two.primaryColor.toUpperCase() &&
  one.accentColor.toUpperCase() === two.accentColor.toUpperCase();
export function Look() {
  const saved = useQuery({
    queryKey: ["admin", "configuration"],
    queryFn: () => api<PlatformConfiguration>("/configuration"),
  });
  if (!saved.data)
    return saved.error ? (
      <Alert>{saved.error.message}</Alert>
    ) : (
      <Loading label="Loading the name and colours" />
    );
  return <LookForm key={saved.data.revision} saved={saved.data} />;
}
/** The whole page shows a colour while it is being picked. Leaving puts the saved ones back. */
function LookForm({ saved }: { saved: PlatformConfiguration }) {
  const { show } = useBranding(),
    { busy, run, problem } = useAction("admin");
  const [draft, setDraft] = useState(saved),
    kept = useRef(saved);
  useEffect(() => () => show(kept.current), [show]);
  function change(part: Partial<PlatformConfiguration>) {
    const next = { ...draft, ...part };
    setDraft(next);
    // Without a name the menu would be empty.
    show({ ...next, brandName: next.brandName.trim() || saved.brandName });
  }
  const changed =
    !same(draft, saved) ||
    draft.brandName !== saved.brandName ||
    draft.supportEmail !== saved.supportEmail;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
      <Card>
        <form
          className="space-y-6"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              kept.current = await api<PlatformConfiguration>(
                "/admin/configuration",
                { method: "PATCH", body: JSON.stringify(draft) },
              );
              show(kept.current);
              return "Name and colours saved. Everyone sees them now.";
            });
          }}
        >
          <fieldset>
            <legend className="font-bold">Colours</legend>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              This page changes while you pick. Everyone else sees the new
              colours after you save.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {pairs.map((pair) => (
                <button
                  key={pair.name}
                  type="button"
                  aria-pressed={same(pair, draft)}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-left text-sm font-semibold transition-colors",
                    same(pair, draft)
                      ? "border-link bg-tint"
                      : "border-line hover:border-link",
                  )}
                  onClick={() =>
                    change({
                      primaryColor: pair.primaryColor,
                      accentColor: pair.accentColor,
                    })
                  }
                >
                  <span aria-hidden className="flex shrink-0">
                    <span
                      className="size-7 rounded-full border-2 border-surface"
                      style={{ background: pair.primaryColor }}
                    />
                    <span
                      className="-ml-3 size-7 rounded-full border-2 border-surface"
                      style={{ background: pair.accentColor }}
                    />
                  </span>
                  {pair.name}
                </button>
              ))}
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Colour
                label="Main colour"
                hint="Menu, headings and most buttons."
                value={draft.primaryColor}
                onChange={(primaryColor) => change({ primaryColor })}
              />
              <Colour
                label="Accent colour"
                hint="The sign-up buttons and small highlights."
                value={draft.accentColor}
                onChange={(accentColor) => change({ accentColor })}
              />
            </div>
          </fieldset>
          <div className="grid gap-4 border-t border-line pt-6 sm:grid-cols-2">
            <Field label="Product name">
              <Input
                value={draft.brandName}
                required
                maxLength={60}
                onChange={(event) => change({ brandName: event.target.value })}
              />
            </Field>
            <Field
              label="Support email"
              hint="Clients write here when they need help."
            >
              <Input
                type="email"
                value={draft.supportEmail}
                required
                maxLength={254}
                onChange={(event) =>
                  change({ supportEmail: event.target.value })
                }
              />
            </Field>
          </div>
          {problem}
          <div className="flex flex-wrap gap-3">
            <Button loading={busy} disabled={!changed}>
              Save name and colours
            </Button>
            {changed && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => change(saved)}
              >
                Undo
              </Button>
            )}
          </div>
        </form>
      </Card>
      <Preview name={draft.brandName.trim() || saved.brandName} />
    </div>
  );
}
/** A colour box and its code, for people who have the exact code of their brand. */
function Colour({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <Field label={label} hint={hint}>
      <CodeBox
        value={typed ?? value.toUpperCase()}
        colour={value}
        name={label}
        onPick={(colour) => {
          setTyped(null);
          onChange(colour.toUpperCase());
        }}
        onType={(text) => {
          const code = `#${text.trim().replace(/^#/, "")}`;
          setTyped(text);
          if (/^#[0-9a-f]{6}$/i.test(code)) onChange(code.toUpperCase());
        }}
        onLeave={() => setTyped(null)}
      />
    </Field>
  );
}
function CodeBox({
  value,
  colour,
  name,
  onPick,
  onType,
  onLeave,
  ...props
}: {
  value: string;
  colour: string;
  name: string;
  onPick: (colour: string) => void;
  onType: (text: string) => void;
  onLeave: () => void;
  id?: string;
  "aria-describedby"?: string;
}) {
  return (
    <div className="flex gap-2">
      <input
        type="color"
        aria-label={`Pick the ${name.toLowerCase()}`}
        value={colour}
        className="h-11 w-14 shrink-0 cursor-pointer rounded-xl border border-line bg-surface p-1"
        onChange={(event) => onPick(event.target.value)}
      />
      <Input
        {...props}
        className="font-mono uppercase"
        maxLength={7}
        spellCheck={false}
        autoComplete="off"
        value={value}
        onChange={(event) => onType(event.target.value)}
        onBlur={onLeave}
      />
    </div>
  );
}
/** A small home page. The text colours are worked out from the two colours, so it stays readable. */
function Preview({ name }: { name: string }) {
  return (
    <div className="lg:sticky lg:top-6">
      <h2 className="mb-3 text-sm font-semibold text-muted">
        How it looks to visitors
      </h2>
      <div
        aria-hidden
        className="overflow-hidden rounded-2xl border border-line bg-surface"
      >
        <div className="flex items-center gap-2 border-b border-line px-4 py-3 text-sm font-extrabold">
          <Mark className="size-6" />
          <span className="truncate">{name}</span>
        </div>
        <div className="bg-brand p-5 text-on-brand">
          <p className="font-display text-xl font-extrabold leading-snug">
            Every WhatsApp enquiry answered
          </p>
          <span className="mt-4 inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-bold text-on-accent">
            Start free
            <ArrowRight size={15} />
          </span>
        </div>
        <div className="space-y-2.5 bg-page p-5 text-sm">
          <p className="w-fit rounded-2xl rounded-bl-md bg-surface px-3.5 py-2">
            Is this in stock?
          </p>
          <p className="ml-auto w-fit rounded-2xl rounded-br-md bg-brand px-3.5 py-2 text-on-brand">
            Yes. How many do you need?
          </p>
          <p className="pt-1 font-semibold text-link">See the plans</p>
        </div>
      </div>
    </div>
  );
}
