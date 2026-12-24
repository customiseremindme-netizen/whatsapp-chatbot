"use client";
import { Button } from "@portalflow/ui";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-start justify-center px-5">
      <h1 className="text-3xl font-extrabold">This page did not load</h1>
      <p className="mt-3 text-muted">
        Your information is safe. Try once more. If it keeps happening, contact
        support.
      </p>
      <Button className="mt-6" onClick={reset}>
        Try again
      </Button>
    </main>
  );
}
