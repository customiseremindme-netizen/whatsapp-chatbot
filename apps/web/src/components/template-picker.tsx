"use client";
import { useState } from "react";
import { flowTemplates, type FlowTemplate } from "@portalflow/shared";
import { cn } from "@portalflow/ui";
import { LoaderCircle } from "lucide-react";
/** The ready-made chatbots as buttons. */
export function TemplatePicker({
  busy,
  onPick,
}: {
  busy: boolean;
  onPick: (template: FlowTemplate) => void;
}) {
  const [picked, setPicked] = useState("");
  return (
    <ul className="grid gap-2.5 sm:grid-cols-2">
      {flowTemplates.map((template) => (
        <li key={template.id}>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setPicked(template.id);
              onPick(template);
            }}
            className={cn(
              "flex h-full w-full cursor-pointer items-start justify-between gap-3 rounded-xl border border-line bg-surface p-4 text-left transition-[border-color,opacity] duration-150 hover:border-link disabled:cursor-default",
              busy && picked !== template.id && "opacity-50",
            )}
          >
            <span>
              <span className="block text-sm font-bold">{template.name}</span>
              <span className="mt-1 block text-sm leading-relaxed text-muted">
                {template.summary}
              </span>
            </span>
            {busy && picked === template.id && (
              <LoaderCircle
                aria-label="Creating"
                size={18}
                className="shrink-0 animate-spin text-link"
              />
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}
