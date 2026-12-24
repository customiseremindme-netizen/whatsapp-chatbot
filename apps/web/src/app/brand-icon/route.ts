import { brandColours } from "../../lib/colour";
import { readConfiguration } from "../../lib/server";
/** The picture in the browser tab, in the saved colours. */
export const dynamic = "force-dynamic";
export async function GET() {
  const { primaryColor, accentColor } = await readConfiguration();
  const colours = brandColours(primaryColor, accentColor);
  return new Response(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none" stroke-width="3" stroke-linecap="round"><path d="M9 3h14a7 7 0 0 1 7 7v8a7 7 0 0 1-7 7h-7.6l-5.7 4.6A1 1 0 0 1 8 28.8V25a7 7 0 0 1-6-7v-8a7 7 0 0 1 7-7Z" fill="${colours["--brand"]}"/><path d="M9.5 11h13" stroke="${colours["--on-brand"]}"/><path d="M9.5 17.2h7" stroke="${colours["--accent"]}"/></svg>`,
    {
      headers: {
        "Content-Type": "image/svg+xml",
        "Cache-Control": "public, max-age=3600",
      },
    },
  );
}
