import Link from "next/link";
import { Layers } from "lucide-react";
import { Button } from "@portalflow/ui";
import { BrandName } from "./branding";
export function SiteHeader() {
  return (
    <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 p-6">
      <Link className="flex items-center gap-2 text-xl font-bold" href="/">
        <Layers className="text-blue-600" />
        <BrandName />
      </Link>
      <nav className="flex gap-1 sm:gap-3">
        <Button asChild variant="ghost">
          <Link href="/pricing">Pricing</Link>
        </Button>
        <Button asChild variant="ghost">
          <Link href="/login">Sign in</Link>
        </Button>
        <Button asChild>
          <Link href="/register">Start free</Link>
        </Button>
      </nav>
    </header>
  );
}
export function SiteFooter() {
  return (
    <footer className="mx-auto max-w-6xl border-t border-slate-200 p-6 text-sm text-slate-500 dark:border-slate-800">
      <BrandName /> · Independent software that uses the official WhatsApp
      Business Platform. Not affiliated with Meta.
    </footer>
  );
}
