import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { cn } from "@portalflow/ui";
import "./globals.css";
import { fonts } from "./fonts";
import Providers from "./providers";
import { brandColours } from "../lib/colour";
import { readConfiguration } from "../lib/server";
export async function generateMetadata(): Promise<Metadata> {
  const { brandName, primaryColor, accentColor } = await readConfiguration();
  const title = `${brandName}: WhatsApp chatbot and team inbox`,
    description =
      "A chatbot answers your WhatsApp customers at once, writes down what they need and calls your team when a person should step in. Free to start.";
  return {
    metadataBase: new URL(process.env.WEB_ORIGIN ?? "http://localhost:3000"),
    title: { default: title, template: `%s | ${brandName}` },
    description,
    openGraph: { title, description, siteName: brandName, type: "website" },
    // The colours in the address make browsers fetch the picture again after a change.
    icons: {
      icon: `/brand-icon?${primaryColor}${accentColor}`.replaceAll("#", ""),
    },
  };
}
export async function generateViewport(): Promise<Viewport> {
  return { themeColor: (await readConfiguration()).primaryColor };
}
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [configuration, saved] = await Promise.all([
    readConfiguration(),
    // Reading a cookie also makes every page fresh, which the script policy needs.
    cookies(),
  ]);
  return (
    <html
      lang="en"
      // Pages open at the top at once. Only links within a page glide.
      data-scroll-behavior="smooth"
      className={cn(fonts, saved.get("theme")?.value === "dark" && "dark")}
      style={
        brandColours(
          configuration.primaryColor,
          configuration.accentColor,
        ) as React.CSSProperties
      }
    >
      <body>
        <Providers configuration={configuration}>{children}</Providers>
      </body>
    </html>
  );
}
