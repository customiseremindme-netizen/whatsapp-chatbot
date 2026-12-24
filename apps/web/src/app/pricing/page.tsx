import type { Metadata } from "next";
import { Alert, Card } from "@portalflow/ui";
import { PlansWithSlider } from "../../components/pricing";
import { Questions, questions } from "../../components/questions";
import { SiteFooter, SiteHeader } from "../../components/site";
import { StartButton } from "../../components/start";
import { messagesPerEnquiry } from "../../lib/demo";
import { count, rupees } from "../../lib/format";
import { readPricing } from "../../lib/server";
export const metadata: Metadata = {
  title: "Prices",
  description:
    "Start free, without a card. Every plan includes the chatbot builder, the team inbox, contacts and leads.",
};
export default async function Pricing() {
  const pricing = await readPricing();
  return (
    <>
      <SiteHeader />
      <main>
        <div className="on-brand bg-brand text-on-brand">
          <div className="mx-auto max-w-7xl px-5 pb-28 pt-10 sm:pb-36 sm:pt-14 lg:px-8">
            <h1 className="max-w-3xl text-4xl font-extrabold leading-[1.08] sm:text-6xl">
              Start free. Pay when your enquiries grow.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed opacity-85">
              Every plan includes the chatbot builder, the team inbox, contacts
              and leads. Change or cancel at any time.
            </p>
          </div>
        </div>
        <div className="mx-auto -mt-16 max-w-7xl px-5 pb-20 sm:-mt-20 lg:px-8">
          {pricing ? (
            <>
              <PlansWithSlider
                pricing={pricing}
                perEnquiry={messagesPerEnquiry}
              />
              {!!pricing.packs.length && (
                <Card className="mt-4 grid grid-cols-1 items-center gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                  <div>
                    <h2 className="text-lg font-extrabold">
                      A busy month? Add messages.
                    </h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted">
                      Unused messages from a pack do not expire.
                    </p>
                  </div>
                  <ul className="grid gap-3 sm:grid-cols-3">
                    {pricing.packs.map((pack) => (
                      <li
                        key={pack.id}
                        className="rounded-xl bg-tint px-4 py-3"
                      >
                        <span className="block font-display text-xl font-extrabold tabular-nums">
                          {rupees(pack.pricePaise)}
                        </span>
                        <span className="text-sm text-muted">
                          {count(pack.messages)} messages
                        </span>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </>
          ) : (
            <Card>
              <Alert>The prices did not load. Reload this page to retry.</Alert>
            </Card>
          )}
          <section className="mt-20 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)] lg:gap-20">
            <div>
              <h2 className="text-3xl font-extrabold leading-tight sm:text-4xl">
                About the prices
              </h2>
              <p className="mt-4 leading-relaxed text-muted">
                Not sure yet? Begin with the free plan and change it later.
              </p>
              <StartButton className="mt-6" />
            </div>
            <Questions
              items={[
                questions.meta,
                questions.empty,
                questions.cancel,
                questions.number,
              ]}
            />
          </section>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
