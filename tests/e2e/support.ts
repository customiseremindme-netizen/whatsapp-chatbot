import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { spawn, type ChildProcess } from "node:child_process";
import { test, type Page } from "@playwright/test";
import Redis from "../../apps/api/node_modules/ioredis/built/index.js";
export const origin = "http://localhost:3000";
process.loadEnvFile(".env");
const limits = new Redis(process.env.REDIS_URL ?? "redis://localhost:6379");
test.beforeEach(async () => {
  // All tests sign up from one address. Only this application's counters are removed.
  const counters = await limits.keys("limit:*");
  if (counters.length) await limits.del(...counters);
});
test.afterAll(() => limits.disconnect());
/** Different in every run, and in files that run at the same time. */
export const unique = () => randomUUID().slice(0, 8);
export async function signIn(
  page: Page,
  email: string,
  password = "LocalPortalFlow!2026",
) {
  await page.goto(`${origin}/login`);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}
export async function signInAsAdmin(page: Page) {
  await signIn(page, "admin@portalflow.example");
  await page.waitForURL("**/dashboard", { timeout: 20000 });
  await page.getByRole("link", { name: "Super admin", exact: true }).click();
}
/** Fills in the sign-up page that is open now. */
export async function createAccount(
  page: Page,
  { business, name = "Meera Iyer" }: { business?: string; name?: string } = {},
) {
  const email = `browser-${randomUUID()}@example.com`,
    password = "BrowserPassword!2026";
  await page.getByLabel("Your name").fill(name);
  if (business) await page.getByLabel("Business name").fill(business);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create my free account" }).click();
  return { email, password };
}
export async function register(page: Page, business: string, name?: string) {
  await page.goto("/register");
  const account = await createAccount(page, { business, name });
  await page.waitForURL("**/dashboard", { timeout: 20000 });
  return account;
}
/** Runs the program that answers messages while the tests of a file run. */
export function useWorker() {
  let worker: ChildProcess;
  test.beforeAll(() => {
    worker = spawn(
      process.execPath,
      ["--env-file=.env", "apps/worker/dist/main.js"],
      {
        env: { ...process.env, EMAIL_DELIVERY_ENABLED: "false" },
        stdio: "ignore",
      },
    );
  });
  test.afterAll(async () => {
    worker.kill("SIGTERM");
    await once(worker, "exit");
  });
}
