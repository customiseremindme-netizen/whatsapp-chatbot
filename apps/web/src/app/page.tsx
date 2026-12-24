import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@portalflow/ui";
import { Day } from "../components/day";
import { Demo } from "../components/demo";
import { PlanFinder } from "../components/pricing";
import { Questions, questions } from "../components/questions";
import { SiteFooter, SiteHeader } from "../components/site";
import { StartButton } from "../components/start";
import { demoScripts, messagesPerEnquiry, templateChoices } from "../lib/demo";
import { count } from "../lib/format";
import { readPricing } from "../lib/server";
export default async function Home() {
  const pricing = await readPricing();
  const free = pricing?.plans.find((plan) => plan.isDefault);
  const promise = `${free ? `${count(free.monthlyMessages)} messages free every month. ` : ""}No card needed.`;
  return (
    <>
      <SiteHeader />
      <main>
        <section className="on-brand overflow-hidden bg-brand text-on-brand">
          <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-5 pb-16 pt-8 sm:pb-20 sm:pt-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)] lg:gap-14 lg:px-8 lg:pb-24">
            <div>
              <h1 className="text-[2.6rem] font-extrabold leading-[1.06] sm:text-6xl xl:text-[4.2rem]">
                Every WhatsApp enquiry answered, even when your hands are full.
              </h1>
              <p className="mt-5 max-w-lg text-lg leading-relaxed opacity-85 sm:mt-6">
                A chatbot greets your customers, asks what they need and hands
                you a filled-in enquiry. Your team can step in at any time.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-x-3 gap-y-2 sm:mt-9">
                <StartButton className="w-full sm:w-auto" />
                <Button
                  asChild
                  variant="ghost"
                  size="large"
                  className="hidden text-on-brand hover:bg-on-brand/10 sm:inline-flex"
                >
                  <Link href="/pricing">See prices</Link>
                </Button>
              </div>
              <p className="mt-4 text-sm font-medium opacity-85">
                {promise} Runs on the official WhatsApp Business Platform.
              </p>
            </div>
            <div>
              <h2 className="mb-4 text-xl font-extrabold">
                Try it now. You are the customer.
              </h2>
              <Demo scripts={demoScripts} />
            </div>
          </div>
        </section>
        <div>
          <section
            id="day"
            className="mx-auto max-w-7xl px-5 py-20 sm:py-28 lg:px-8"
          >
            <h2 className="max-w-3xl text-3xl font-extrabold leading-tight sm:text-5xl">
              One working day with your chatbot
            </h2>
            <Day />
          </section>
          <section className="border-y border-line bg-surface">
            <div className="mx-auto grid max-w-7xl grid-cols-1 gap-12 px-5 py-20 sm:py-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:gap-20 lg:px-8">
              <div className="lg:sticky lg:top-28 lg:self-start">
                <h2 className="text-3xl font-extrabold leading-tight sm:text-4xl">
                  Start with a chatbot that is already written
                </h2>
                <ol className="mt-8 space-y-6">
                  {[
                    [
                      "Pick a chatbot",
                      "Choose the one closest to your business.",
                    ],
                    [
                      "Change the words",
                      "Test it in your browser until it sounds like you.",
                    ],
                    [
                      "Connect your number",
                      "The page shows where to find each detail at Meta.",
                    ],
                  ].map(([title, text], index) => (
                    <li key={title} className="flex gap-4">
                      <span
                        aria-hidden
                        className="grid size-9 shrink-0 place-content-center rounded-full bg-tint font-display font-extrabold text-link"
                      >
                        {index + 1}
                      </span>
                      <div className="pt-1">
                        <h3 className="font-bold">{title}</h3>
                        <p className="mt-1 leading-relaxed text-muted">
                          {text}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
              <ul className="divide-y divide-line border-y border-line">
                {templateChoices.map(({ id, name, summary }) => (
                  <li key={id}>
                    <Link
                      href={`/register?template=${id}`}
                      className="group flex min-h-18 items-center gap-4 py-3.5 transition-colors hover:text-link"
                    >
                      <span className="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-6">
                        <span className="block shrink-0 font-display text-lg font-bold sm:w-48">
                          {name}
                        </span>
                        <span className="block text-muted">{summary}</span>
                      </span>
                      <ArrowRight
                        aria-hidden
                        size={20}
                        className="shrink-0 text-link transition-transform duration-200 group-hover:translate-x-1"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>
          {pricing && (
            <section className="mx-auto max-w-7xl px-5 py-20 sm:py-28 lg:px-8">
              <h2 className="mb-10 text-3xl font-extrabold leading-tight sm:text-5xl">
                See what it would cost you
              </h2>
              <PlanFinder pricing={pricing} perEnquiry={messagesPerEnquiry} />
            </section>
          )}
          <section
            id="questions"
            className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-5 pb-20 sm:pb-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)] lg:gap-20 lg:px-8"
          >
            <h2 className="text-3xl font-extrabold leading-tight sm:text-4xl">
              Good to know before you start
            </h2>
            <Questions
              items={[
                questions.coding,
                questions.number,
                questions.meta,
                questions.safe,
                questions.cancel,
              ]}
            />
          </section>
          {/* Stays at the lower edge of a phone while the sections above scroll past. */}
          <div className="sticky bottom-0 z-20 border-t border-line bg-surface p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:hidden">
            <StartButton className="w-full" />
          </div>
        </div>
        <section className="on-brand bg-brand text-on-brand">
          <div className="mx-auto flex max-w-7xl flex-col items-start gap-8 px-5 py-16 sm:py-24 lg:flex-row lg:items-center lg:justify-between lg:px-8">
            <h2 className="max-w-2xl text-3xl font-extrabold leading-tight sm:text-5xl">
              Have it ready before your next customer writes.
            </h2>
            <div className="shrink-0">
              <StartButton />
              <p className="mt-3 text-sm font-medium opacity-85">{promise}</p>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
