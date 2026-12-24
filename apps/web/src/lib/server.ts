import {
  defaultConfiguration,
  type PlatformConfiguration,
  type PricingCatalogue,
} from "@portalflow/shared";
/** Reads public details on the server, so pages arrive complete and in the right colours. */
async function read<T>(path: string) {
  try {
    const response = await fetch(
      `${process.env.API_URL ?? "http://localhost:4000"}/api/v1${path}`,
      { next: { revalidate: 10 }, signal: AbortSignal.timeout(3000) },
    );
    return response.ok ? ((await response.json()) as T) : null;
  } catch {
    return null;
  }
}
export const readConfiguration = async () =>
  (await read<PlatformConfiguration>("/configuration")) ?? defaultConfiguration;
export const readPricing = () => read<PricingCatalogue>("/pricing");
