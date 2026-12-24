"use client";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { Mail, Moon, Sun } from "lucide-react";
import type { PlatformConfiguration } from "@portalflow/shared";
import { Button, cn } from "@portalflow/ui";
import { brandColours } from "../lib/colour";
type Branding = Pick<
  PlatformConfiguration,
  "brandName" | "primaryColor" | "accentColor" | "supportEmail"
>;
const Context = createContext<{
  branding: Branding;
  /** Shows other branding at once: a preview in the super admin panel, or a saved change. */
  show: (branding: Branding) => void;
} | null>(null);
export function useBranding() {
  const value = useContext(Context);
  if (!value) throw new Error("Branding context missing");
  return value;
}
export function BrandingProvider({
  saved,
  children,
}: {
  saved: Branding;
  children: React.ReactNode;
}) {
  const [branding, show] = useState(saved);
  useEffect(() => {
    // The server already sent these colours. This follows later changes without a reload.
    for (const [name, colour] of Object.entries(
      brandColours(branding.primaryColor, branding.accentColor),
    ))
      document.documentElement.style.setProperty(name, colour);
  }, [branding.primaryColor, branding.accentColor]);
  const value = useMemo(() => ({ branding, show }), [branding]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export const BrandName = () => <>{useBranding().branding.brandName}</>;
/** A chat bubble with two lines: the question, and the answer in the accent colour. */
export function Mark({
  className,
  inverse = false,
}: {
  className?: string;
  /** For use on the brand colour. */
  inverse?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden
      fill="none"
      strokeWidth="3"
      strokeLinecap="round"
      className={cn("size-8 shrink-0", className)}
    >
      <path
        d="M9 3h14a7 7 0 0 1 7 7v8a7 7 0 0 1-7 7h-7.6l-5.7 4.6A1 1 0 0 1 8 28.8V25a7 7 0 0 1-6-7v-8a7 7 0 0 1 7-7Z"
        className={inverse ? "fill-accent" : "fill-brand dark:fill-accent"}
      />
      <path
        d="M9.5 11h13"
        className={
          inverse ? "stroke-on-accent" : "stroke-on-brand dark:stroke-on-accent"
        }
      />
      <path
        d="M9.5 17.2h7"
        className={
          inverse ? "stroke-on-accent" : "stroke-accent dark:stroke-on-accent"
        }
      />
    </svg>
  );
}
export function SupportLink({ className }: { className?: string }) {
  const { supportEmail } = useBranding().branding;
  return supportEmail === "support@example.com" ? null : (
    <a href={`mailto:${supportEmail}`} className={className}>
      <Mail aria-hidden size={18} className="shrink-0" />
      Contact support
    </a>
  );
}
export function ThemeButton({ className }: { className?: string }) {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Toggle theme"
      title="Light or dark"
      className={className}
      onClick={() => {
        const dark = document.documentElement.classList.toggle("dark");
        // The server reads this cookie, so the next page opens in the same theme.
        document.cookie = `theme=${dark ? "dark" : "light"}; path=/; max-age=31536000; samesite=lax`;
      }}
    >
      <Moon size={19} className="dark:hidden" />
      <Sun size={19} className="hidden dark:block" />
    </Button>
  );
}
