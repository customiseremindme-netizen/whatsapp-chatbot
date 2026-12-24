import Link from "next/link";
import { Button } from "@portalflow/ui";
import { SiteFooter, SiteHeader } from "../components/site";
export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-start justify-center px-5">
        <h1 className="text-3xl font-extrabold sm:text-4xl">
          This page is not here
        </h1>
        <p className="mt-3 text-muted">
          The address may be wrong, or the page was moved.
        </p>
        <Button asChild className="mt-6">
          <Link href="/">Go to the home page</Link>
        </Button>
      </main>
      <SiteFooter />
    </>
  );
}
