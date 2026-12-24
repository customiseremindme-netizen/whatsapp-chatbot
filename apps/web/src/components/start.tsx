import Link from "next/link";
import { cookies } from "next/headers";
import { ArrowRight } from "lucide-react";
import { Button, cn } from "@portalflow/ui";
/** The one main action of the public pages. Someone who is signed in goes to their workspace. */
export async function StartButton({ className }: { className?: string }) {
  const signedIn = (await cookies()).has("pf_csrf");
  return (
    <Button
      asChild
      variant="accent"
      size="large"
      className={cn("group", className)}
    >
      <Link href={signedIn ? "/dashboard" : "/register"}>
        {signedIn ? "Open my workspace" : "Create my free chatbot"}
        <ArrowRight
          aria-hidden
          size={19}
          className="transition-transform duration-200 group-hover:translate-x-1"
        />
      </Link>
    </Button>
  );
}
