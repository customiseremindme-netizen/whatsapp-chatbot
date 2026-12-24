"use client";
import { useState } from "react";
import type { PlanOffer } from "@portalflow/shared";
import { count } from "../lib/format";
/** Enquiries a day. The steps grow, so one slider covers a small shop and a busy one. */
const steps = [3, 5, 10, 15, 20, 30, 45, 60, 90, 130, 200, 300, 400, 500];
/** The smallest plan whose messages are enough, or the largest one. */
export function useFit(plans: PlanOffer[], perEnquiry: number) {
  const [index, setIndex] = useState(3);
  const daily = steps[index]!,
    monthly = daily * 30 * perEnquiry,
    bySize = plans.toSorted((a, b) => a.monthlyMessages - b.monthlyMessages),
    plan = bySize.find((p) => p.monthlyMessages >= monthly) ?? bySize.at(-1);
  return {
    plan,
    enough: !!plan && plan.monthlyMessages >= monthly,
    slider: (
      <EnquirySlider
        index={index}
        setIndex={setIndex}
        monthly={monthly}
        perEnquiry={perEnquiry}
      />
    ),
  };
}
function EnquirySlider({
  index,
  setIndex,
  monthly,
  perEnquiry,
}: {
  index: number;
  setIndex: (index: number) => void;
  monthly: number;
  perEnquiry: number;
}) {
  const daily = steps[index]!;
  return (
    <div>
      <label htmlFor="enquiries" className="text-base">
        How many customers message you in a day?
      </label>
      <p aria-hidden className="mt-3 font-display text-5xl font-extrabold">
        {daily}
      </p>
      <input
        id="enquiries"
        type="range"
        min={0}
        max={steps.length - 1}
        value={index}
        aria-valuetext={`${daily} customers a day`}
        onChange={(event) => setIndex(Number(event.target.value))}
        className="slider mt-3"
        style={
          {
            "--filled": `${(index / (steps.length - 1)) * 100}%`,
          } as React.CSSProperties
        }
      />
      <p className="mt-3 text-sm leading-relaxed text-muted">
        About <b className="text-ink">{count(monthly)} messages a month</b>. The
        quotation chatbot sends {perEnquiry} messages to each customer.
      </p>
    </div>
  );
}
