import Link from "next/link";
import { cookies } from "next/headers";
import { Button, cn } from "@portalflow/ui";
import { BrandName, Mark, SupportLink } from "./branding";
export async function SiteHeader() {
  // Only decides which buttons to show. The workspace itself checks the session.
  const signedIn = (await cookies()).has("pf_csrf");
  return (
    <header className="on-brand sticky top-0 z-30 bg-brand text-on-brand">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-5 sm:h-20 lg:px-8">
        <Link
          href="/"
          className="flex min-w-0 items-center gap-2.5 font-display text-lg font-extrabold tracking-tight sm:text-xl"
        >
          <Mark inverse />
          <span className="truncate">
            <BrandName />
          </span>
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2">
          <Link href="/#day" className={cn(link, "hidden md:flex")}>
            How it works
          </Link>
          <Link href="/pricing" className={cn(link, "hidden sm:flex")}>
            Pricing
          </Link>
          {signedIn ? (
            <Button asChild variant="accent">
              <Link href="/dashboard">Open my workspace</Link>
            </Button>
          ) : (
            <>
              <Link href="/login" className={link}>
                Sign in
              </Link>
              <Button asChild variant="accent">
                <Link href="/register">Start free</Link>
              </Button>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
const link =
  "flex min-h-11 items-center whitespace-nowrap rounded-xl px-3 text-sm font-semibold transition-colors hover:bg-on-brand/10";
export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-10 text-sm text-muted sm:flex-row sm:justify-between lg:px-8">
        <div className="max-w-md">
          <p className="flex items-center gap-2 font-display text-base font-extrabold text-ink">
            <Mark className="size-6" />
            <BrandName />
          </p>
          <p className="mt-3 leading-relaxed">
            Independent software that uses the official WhatsApp Business
            Platform. Not affiliated with Meta.
          </p>
        </div>
        <nav
          aria-label="Footer"
          className="grid grid-cols-2 gap-x-10 gap-y-1 font-medium sm:grid-cols-1"
        >
          {[
            ["/pricing", "Pricing"],
            ["/#questions", "Questions"],
            ["/login", "Sign in"],
          ].map(([href, text]) => (
            <Link
              key={href}
              href={href!}
              className="flex min-h-9 items-center transition-colors hover:text-link"
            >
              {text}
            </Link>
          ))}
          <SupportLink className="flex min-h-9 items-center gap-2 transition-colors hover:text-link" />
        </nav>
      </div>
    </footer>
  );
}
