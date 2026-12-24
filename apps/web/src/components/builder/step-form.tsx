"use client";
import { useRef, useState } from "react";
import { Copy, Plus, Trash2, X } from "lucide-react";
import { stepNames, type FlowNode } from "@portalflow/shared";
import { Button, Field, Input, Notice, Select, Textarea } from "@portalflow/ui";
import { newChoice, units, type CanvasNode } from "../../lib/flow-canvas";
import { aboutStep, checks } from "./steps";
type Data = FlowNode["data"];
export type Change = <K extends keyof Data>(key: K, value: Data[K]) => void;
export function StepForm({
  node,
  problems,
  names,
  choices,
  editable,
  fresh,
  onChange,
  onCopy,
  onDelete,
}: {
  node: CanvasNode;
  problems: string[];
  /** Answers that earlier steps keep. */
  names: string[];
  /** The choices behind a kept answer, when the customer tapped it. */
  choices: (name: string) => Data["options"] | undefined;
  editable: boolean;
  /** Just added, so the person can start typing at once. */
  fresh: boolean;
  onChange: Change;
  onCopy: () => void;
  onDelete: (() => void) | null;
}) {
  const { data, type = "text" } = node,
    menu = type === "buttons" || type === "list",
    most = type === "buttons" ? 3 : 10,
    writes = ["text", "ask", "buttons", "list", "handoff"].includes(type);
  return (
    <fieldset disabled={!editable} className="space-y-5 p-5">
      <p className="text-sm leading-relaxed text-muted">{aboutStep(type)}</p>
      {problems.length > 0 && (
        <Notice tone="warning">
          {problems.map((problem) => (
            <p key={problem}>{problem}</p>
          ))}
        </Notice>
      )}
      {type === "start" && (
        <Field label="When should it start?">
          <Select
            value={data.trigger}
            onChange={(e) =>
              onChange("trigger", e.target.value as Data["trigger"])
            }
          >
            <option value="first">When a customer writes the first time</option>
            <option value="keyword">When a customer sends one word</option>
          </Select>
        </Field>
      )}
      {type === "start" && data.trigger === "keyword" && (
        <Field
          label="Word that starts it"
          hint="The customer must send exactly this. Capital letters do not matter."
        >
          <Input
            value={data.value}
            maxLength={100}
            placeholder="price"
            onChange={(e) => onChange("value", e.target.value)}
          />
        </Field>
      )}
      {writes && (
        <Message
          value={data.text}
          most={menu ? 1024 : 4096}
          names={names}
          focus={fresh}
          onChange={(text) => onChange("text", text)}
        />
      )}
      {type === "ask" && (
        <Field
          label="What kind of answer?"
          hint={
            data.inputKind === "text"
              ? undefined
              : "The chatbot asks again when the answer does not fit."
          }
        >
          <Select
            value={data.inputKind}
            onChange={(e) =>
              onChange("inputKind", e.target.value as Data["inputKind"])
            }
          >
            <option value="text">Any text</option>
            <option value="number">A number</option>
            <option value="email">An email address</option>
          </Select>
        </Field>
      )}
      {menu && (
        <div>
          <p className="mb-2 text-sm font-semibold">Choices</p>
          <ul className="space-y-2">
            {data.options.map((option, index) => (
              <li key={option.id} className="flex gap-2">
                <Input
                  aria-label={`Choice ${index + 1}`}
                  value={option.title}
                  maxLength={20}
                  onChange={(e) =>
                    onChange(
                      "options",
                      data.options.map((o) =>
                        o.id === option.id
                          ? { ...o, title: e.target.value }
                          : o,
                      ),
                    )
                  }
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove choice ${index + 1}`}
                  onClick={() =>
                    onChange(
                      "options",
                      data.options.filter((o) => o.id !== option.id),
                    )
                  }
                >
                  <X size={16} />
                </Button>
              </li>
            ))}
          </ul>
          {data.options.length < most && (
            <Button
              type="button"
              variant="outline"
              size="small"
              className="mt-2"
              onClick={() =>
                onChange("options", [
                  ...data.options,
                  newChoice(`Choice ${data.options.length + 1}`),
                ])
              }
            >
              <Plus aria-hidden size={15} />
              Add a choice
            </Button>
          )}
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Up to 20 letters each. Every choice can lead to its own step.
          </p>
        </div>
      )}
      {type === "condition" && (
        <>
          <Field label="Which answer?">
            <Select
              value={data.variable}
              onChange={(e) => onChange("variable", e.target.value)}
            >
              <option value="">Pick an answer</option>
              {[...new Set([...names, data.variable].filter(Boolean))].map(
                (name) => (
                  <option key={name}>{name}</option>
                ),
              )}
            </Select>
          </Field>
          <Field label="Go to Yes when it">
            <Select
              value={data.operator}
              onChange={(e) =>
                onChange("operator", e.target.value as Data["operator"])
              }
            >
              {Object.entries(checks).map(([value, words]) => (
                <option key={value} value={value}>
                  {words}
                </option>
              ))}
            </Select>
          </Field>
          {data.operator !== "exists" && (
            <Expected
              data={data}
              choices={choices(data.variable)}
              onChange={onChange}
            />
          )}
        </>
      )}
      {(type === "apply_tag" || type === "remove_tag") && (
        <Field label="Tag" hint="Use tags to find contacts later.">
          <Input
            value={data.value}
            maxLength={40}
            placeholder="Wholesale"
            autoFocus={fresh}
            onChange={(e) => onChange("value", e.target.value)}
          />
        </Field>
      )}
      {["ask", "buttons", "list", "set_variable"].includes(type) && (
        <Field
          label="Save the answer as"
          hint={
            <>
              Write {"{{"}
              {data.variable || "name"}
              {"}}"} in a later message to show it.
            </>
          }
        >
          <Input
            value={data.variable}
            maxLength={50}
            spellCheck={false}
            autoCapitalize="none"
            onChange={(e) =>
              onChange("variable", e.target.value.replaceAll(" ", "_"))
            }
          />
        </Field>
      )}
      {type === "set_variable" && (
        <Field label="Value">
          <Input
            value={data.value}
            maxLength={1000}
            onChange={(e) => onChange("value", e.target.value)}
          />
        </Field>
      )}
      {type === "delay" && (
        <Duration
          label="How long?"
          value={data.delaySeconds}
          most={604800}
          onChange={(seconds) => onChange("delaySeconds", seconds)}
        />
      )}
      {type === "delay" && data.delaySeconds >= 86400 && (
        <Notice tone="warning">
          WhatsApp allows replies only within 24 hours of the customer’s last
          message. After that the chatbot stops here.
        </Notice>
      )}
      {(type === "ask" || menu) && (
        <Duration
          label="Stop waiting after"
          hint="If no answer comes by then, the chatbot ends quietly."
          value={data.timeoutSeconds}
          most={86400}
          onChange={(seconds) => onChange("timeoutSeconds", seconds)}
        />
      )}
      <Field label="Name of this step" hint="Only you and your team see it.">
        <Input
          // Older chatbots hold a short code here instead of a name.
          value={data.label === type.replaceAll("_", " ") ? "" : data.label}
          placeholder={stepNames[type]}
          maxLength={100}
          onChange={(e) => onChange("label", e.target.value)}
        />
      </Field>
      {editable && type !== "start" && (
        <div className="flex gap-2 border-t border-line pt-5">
          <Button type="button" variant="outline" size="small" onClick={onCopy}>
            <Copy aria-hidden size={15} />
            Copy
          </Button>
          {onDelete && (
            <Button
              type="button"
              variant="outline"
              size="small"
              className="hover:border-bad hover:text-bad"
              onClick={onDelete}
            >
              <Trash2 aria-hidden size={15} />
              Delete step
            </Button>
          )}
        </div>
      )}
    </fieldset>
  );
}
/** The message with buttons that put a customer's earlier answer into the text. */
function Message({
  value,
  most,
  names,
  focus,
  onChange,
}: {
  value: string;
  most: number;
  names: string[];
  focus: boolean;
  onChange: (text: string) => void;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const unknown = [...value.matchAll(/{{\s*(\w+)\s*}}/g)]
    .map((match) => match[1]!)
    .find((name) => name !== "phone" && !names.includes(name));
  return (
    <div>
      <Field
        label="Message"
        error={
          unknown
            ? `No earlier step saves “${unknown}”, so customers see nothing there.`
            : undefined
        }
      >
        <Textarea
          ref={field}
          value={value}
          maxLength={most}
          autoFocus={focus}
          placeholder="Type what the customer reads"
          className="min-h-28"
          onChange={(e) => onChange(e.target.value)}
        />
      </Field>
      {names.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted">
          Put in an answer:
          {names.map((name) => (
            <button
              key={name}
              type="button"
              className="min-h-8 cursor-pointer rounded-lg bg-tint px-2.5 font-semibold text-link transition-colors hover:bg-line"
              onClick={() => {
                const area = field.current!,
                  text = `{{${name}}}`,
                  from = area.selectionStart,
                  next =
                    value.slice(0, from) +
                    text +
                    value.slice(area.selectionEnd);
                if (next.length > most) return;
                onChange(next);
                area.focus();
                requestAnimationFrame(() =>
                  area.setSelectionRange(
                    from + text.length,
                    from + text.length,
                  ),
                );
              }}
            >
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
function Expected({
  data,
  choices,
  onChange,
}: {
  data: Data;
  choices: Data["options"] | undefined;
  onChange: Change;
}) {
  return choices && data.operator === "equals" ? (
    <Field label="This choice">
      <Select
        value={data.value}
        onChange={(e) => onChange("value", e.target.value)}
      >
        <option value="">Pick a choice</option>
        {choices.map((choice) => (
          <option key={choice.id} value={choice.id}>
            {choice.title}
          </option>
        ))}
      </Select>
    </Field>
  ) : (
    <Field
      label={data.operator === "gte" ? "This number" : "This text"}
      hint={
        data.operator === "gte" ? undefined : "Capital letters do not matter."
      }
    >
      <Input
        value={data.value}
        maxLength={1000}
        inputMode={data.operator === "gte" ? "decimal" : undefined}
        onChange={(e) => onChange("value", e.target.value)}
      />
    </Field>
  );
}
function Duration({
  label,
  hint,
  value,
  most,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  most: number;
  onChange: (seconds: number) => void;
}) {
  const [size, setSize] = useState<number>(
    () => units.find(([, size]) => value % size === 0)![1],
  );
  const [typed, setTyped] = useState(String(value / size));
  const set = (text: string, unit: number) => {
    setTyped(text);
    setSize(unit);
    const seconds = Math.round(Number(text) * unit);
    if (seconds >= 1) onChange(Math.min(seconds, most));
  };
  const amount = Number(typed) * size;
  return (
    <Field
      label={label}
      hint={hint}
      error={
        amount > most
          ? `At most ${most / 86400 === 1 ? "24 hours" : `${most / 86400} days`}.`
          : amount < 1
            ? "Type a number above 0."
            : undefined
      }
    >
      <DurationInputs typed={typed} size={size} onChange={set} />
    </Field>
  );
}
function DurationInputs({
  typed,
  size,
  onChange,
  ...field
}: {
  typed: string;
  size: number;
  onChange: (text: string, unit: number) => void;
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}) {
  return (
    <div className="flex gap-2">
      <Input
        {...field}
        type="number"
        min={1}
        value={typed}
        className="w-24"
        onChange={(e) => onChange(e.target.value, size)}
      />
      <Select
        aria-label="Unit"
        value={size}
        onChange={(e) => onChange(typed, Number(e.target.value))}
      >
        {[...units].reverse().map(([unit, seconds]) => (
          <option key={unit} value={seconds}>
            {unit}s
          </option>
        ))}
      </Select>
    </div>
  );
}
