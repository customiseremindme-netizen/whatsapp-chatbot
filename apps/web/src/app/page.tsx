import Link from "next/link";
import { ArrowRight, Bot, ShieldCheck, Users } from "lucide-react";
import { Button, Card } from "@portalflow/ui";
import { SiteFooter, SiteHeader } from "../components/site";
export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-6 py-20">
        <div className="max-w-3xl">
          <p className="mb-6 text-sm font-semibold uppercase tracking-widest text-blue-600">
            WhatsApp chatbot and team inbox
          </p>
          <h1 className="text-5xl font-bold leading-tight tracking-tight sm:text-7xl">
            Answer every WhatsApp enquiry, even when you are busy.
          </h1>
          <p className="my-8 max-w-xl text-lg leading-relaxed text-slate-500">
            Build a chatbot without code. It replies at once, collects the
            customer’s details, and hands the conversation to your team when a
            person is needed.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild>
              <Link href="/register">
                Start free <ArrowRight size={18} />
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/pricing">See pricing</Link>
            </Button>
          </div>
        </div>
        <div className="mt-20 grid gap-6 md:grid-cols-3">
          {[
            [
              Bot,
              "Chatbots without code",
              "Start from ten ready templates, change the words, and test before you publish.",
            ],
            [
              Users,
              "One shared inbox",
              "Your team sees every conversation, takes over from the chatbot, and leaves notes.",
            ],
            [
              ShieldCheck,
              "Official and private",
              "Uses the official WhatsApp Business Platform. Every business sees only its own data.",
            ],
          ].map(([Icon, title, body]) => {
            const Glyph = Icon as typeof Users;
            return (
              <Card key={String(title)}>
                <Glyph className="mb-5 text-blue-600" />
                <h2 className="font-semibold">{String(title)}</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-500">
                  {String(body)}
                </p>
              </Card>
            );
          })}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
