"use client";
import { useState } from "react";
import { Button, cn, Select } from "@portalflow/ui";
import { leadStages } from "../lib/labels";
import { Bubble } from "./chat";
/** Three moments of a working day. Each picture is a small working copy of the real screen. */
export function Day() {
  return (
    <ol className="mt-12 space-y-14 lg:space-y-20">
      <Moment
        time="8:40 am"
        title="The shop is still closed. The chatbot is not."
        text="It greets the customer, asks your questions and writes the answers down. You choose the words, and no code is needed."
      >
        <Words />
      </Moment>
      <Moment
        time="1:15 pm"
        title="A customer asks for something special. You step in."
        text="Press “Take over” and the chatbot goes quiet while your team replies in the same chat. Everyone works from one inbox."
      >
        <TakeOver />
      </Moment>
      <Moment
        time="6:30 pm"
        title="Every enquiry of the day is on one list."
        text="The name, the item and the quantity are already filled in. Mark each enquiry as you follow it up, so none is forgotten."
      >
        <Enquiries />
      </Moment>
    </ol>
  );
}
function Moment({
  time,
  title,
  text,
  children,
}: React.PropsWithChildren<{ time: string; title: string; text: string }>) {
  return (
    <li className="grid grid-cols-1 items-center gap-5 lg:grid-cols-[9rem_minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-12">
      <p className="font-display text-xl font-extrabold text-link lg:text-2xl">
        {time}
      </p>
      <div>
        <h3 className="text-xl font-extrabold leading-snug sm:text-2xl">
          {title}
        </h3>
        <p className="mt-3 max-w-md leading-relaxed text-muted">{text}</p>
      </div>
      <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
        {children}
      </div>
    </li>
  );
}
function Words() {
  const [question, setQuestion] = useState("What do you need?");
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div>
        <label htmlFor="sample-question">What should it ask?</label>
        <textarea
          id="sample-question"
          className="input min-h-28 resize-none"
          maxLength={120}
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
        />
        <p className="mt-1.5 text-xs text-muted">Change the words here.</p>
      </div>
      <div className="flex min-h-40 flex-col justify-end gap-2 rounded-xl bg-page p-3">
        <Bubble from="chatbot">{question || "…"}</Bubble>
        <Bubble from="customer">Cotton tote bags</Bubble>
      </div>
    </div>
  );
}
function TakeOver() {
  const [person, setPerson] = useState(false);
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <span
            aria-hidden
            className={cn(
              "size-2 rounded-full",
              person ? "bg-link" : "bg-good",
            )}
          />
          {person ? "You are answering" : "The chatbot is answering"}
        </p>
        <Button
          variant={person ? "outline" : "default"}
          size="small"
          aria-pressed={person}
          onClick={() => setPerson(!person)}
        >
          {person ? "Give back to chatbot" : "Take over"}
        </Button>
      </div>
      <div className="mt-4 flex min-h-44 flex-col justify-end gap-2 rounded-xl bg-page p-3">
        <Bubble from="chatbot">What quantity do you need?</Bubble>
        <Bubble from="customer">
          200, but can you print our logo on them?
        </Bubble>
        {person ? (
          <Bubble from="team">
            Hello Ananya, Priya here. Yes, we can. Please send me your logo.
          </Bubble>
        ) : (
          <Bubble from="chatbot">
            Thanks Ananya. Your request for 200 × Cotton tote bags has been
            recorded.
          </Bubble>
        )}
      </div>
    </div>
  );
}
function Enquiries() {
  const [stages, setStages] = useState(["NEW", "QUOTATION_SENT", "WON"]);
  return (
    <ul className="divide-y divide-line">
      {[
        ["Ananya", "200 × Cotton tote bags"],
        ["Rahul", "12 × Office chairs"],
        ["Farida", "Saturday evening visit"],
      ].map(([name, need], index) => (
        <li
          key={name}
          className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
        >
          <div className="min-w-0">
            <p className="font-semibold">{name}</p>
            <p className="text-pretty text-sm text-muted">{need}</p>
          </div>
          <Select
            aria-label={`Sample stage for ${name}`}
            className="w-44 shrink-0"
            value={stages[index]}
            onChange={(event) =>
              setStages(stages.with(index, event.target.value))
            }
          >
            {Object.entries(leadStages).map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </Select>
        </li>
      ))}
    </ul>
  );
}
