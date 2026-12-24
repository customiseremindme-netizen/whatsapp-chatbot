import {
  defaultConfiguration,
  type PlatformConfiguration,
  type PricingCatalogue,
} from "@portalflow/shared";
async function load<T>(path: string) {
  try {
    const response = await fetch(
      `${process.env.API_URL ?? "http://localhost:4000"}/api/v1${path}`,
      { cache: "no-store", signal: AbortSignal.timeout(3000) },
    );
    return response.ok ? ((await response.json()) as T) : null;
  } catch {
    return null;
  }
}
/** The last answers. A changed price or colour is on the site after this many milliseconds. */
const kept = new Map<string, { until: number; answer: Promise<unknown> }>(),
  moment = 3000;
/** Reads public details on the server, so pages arrive complete and in the right colours. */
function read<T>(path: string) {
  const last = kept.get(path);
  if (last && last.until > Date.now()) return last.answer as Promise<T | null>;
  // While the API is away, for example during an update, the last answer still serves.
  const answer = load<T>(path).then(
    async (fresh) => fresh ?? ((await last?.answer) as T | null) ?? null,
  );
  kept.set(path, { until: Date.now() + moment, answer });
  return answer;
}
export const readConfiguration = async () =>
  (await read<PlatformConfiguration>("/configuration")) ?? defaultConfiguration;
export const readPricing = () => read<PricingCatalogue>("/pricing");
