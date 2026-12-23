/**
 * Runs the integration tests in parallel. Each lane gets its own temporary database, its own
 * API process and its own fake Meta/Razorpay address, so lanes cannot affect each other and
 * your development data is never touched.
 *
 *   pnpm test:integration                 every file
 *   pnpm test:integration billing         only files whose name contains "billing"
 */
import { spawn } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import { availableParallelism } from "node:os";
import Redis from "../apps/api/node_modules/ioredis/built/index.js";
import pg from "../packages/database/node_modules/pg/lib/index.js";
if (process.env.NODE_ENV === "production")
  throw new Error("Development tests only");
const filter = process.argv.slice(2);
const folder = "tests/integration";
const files = readdirSync(folder)
  .filter((name) => name.endsWith(".test.ts"))
  .filter((name) => !filter.length || filter.some((f) => name.includes(f)))
  // Longest first, so lanes finish at about the same time.
  .sort(
    (a, b) => statSync(`${folder}/${b}`).size - statSync(`${folder}/${a}`).size,
  );
if (!files.length) throw new Error("No matching test files");
// The slowest file runs as two halves. The second pattern is the exact opposite of the
// first, so together they always cover every test in the file.
const templates = "executes the '.* template";
const jobs = files.flatMap((file) =>
  file === "bots.test.ts"
    ? [
        { file, only: templates },
        { file, only: `^(?!.*${templates})` },
      ]
    : [{ file }],
);
const lanes = Math.min(jobs.length, Math.max(1, availableParallelism()), 6);
const base = new URL(process.env.DATABASE_URL);
const address = (name) => {
  const url = new URL(base);
  url.pathname = `/${name}`;
  return url.toString();
};
const run = `pf_test_${process.pid}`;
const admin = new pg.Client({ connectionString: base.toString() });
const children = new Set();
function start(command, args, env, collect = true) {
  const child = spawn(command, args, {
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  children.add(child);
  let output = "";
  for (const stream of [child.stdout, child.stderr])
    stream.on("data", (chunk) => {
      if (collect) output += chunk;
    });
  const done = new Promise((resolve) =>
    child.on("exit", (code) => {
      children.delete(child);
      resolve({ code: code ?? 1, output });
    }),
  );
  return { child, done, output: () => output };
}
const created = [];
async function database(name, template) {
  await admin.query(
    `CREATE DATABASE "${name}"${template ? ` TEMPLATE "${template}"` : ""}`,
  );
  created.push(name);
}
let failed = false;
async function lane(index) {
  const name = `${run}_${index}`,
    port = 4100 + index,
    providers = 4200 + index;
  const redis = new URL(process.env.REDIS_URL);
  redis.pathname = `/${index + 1}`;
  const env = {
    NODE_ENV: "test",
    DATABASE_URL: address(name),
    REDIS_URL: redis.toString(),
    PORT: String(port),
    TEST_API_URL: `http://localhost:${port}/api/v1`,
    META_GRAPH_BASE_URL: `http://localhost:${providers}/graph`,
    RAZORPAY_BASE_URL: `http://localhost:${providers}/razorpay`,
    TEST_PROVIDER_PORT: String(providers),
    VITE_CONFIG_NATIVE_IGNORE_WARNING: "true",
  };
  const api = start(process.execPath, ["apps/api/dist/main.js"], env);
  const limits = new Redis(env.REDIS_URL);
  try {
    const health = `${env.TEST_API_URL}/health`;
    for (let attempt = 0; ; attempt++) {
      if (
        await fetch(health).then(
          (r) => r.ok,
          () => false,
        )
      )
        break;
      if (attempt > 120 || api.child.exitCode !== null)
        throw new Error(`API did not start:\n${api.output()}`);
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      // Every file starts with a fresh allowance. Only this application's counters are removed.
      const counters = await limits.keys("limit:*");
      if (counters.length) await limits.del(...counters);
      const result = await start(
        process.execPath,
        [
          "node_modules/vitest/vitest.mjs",
          "run",
          "--config",
          "vitest.integration.config.ts",
          `${folder}/${job.file}`,
          ...(job.only ? ["-t", job.only] : []),
        ],
        env,
      ).done;
      if (result.code) {
        failed = true;
        console.log(
          `\n--- API log for ${job.file} ---\n${api
            .output()
            .split("\n")
            .filter((line) => !line.includes(" LOG"))
            .join("\n")
            .slice(-3000)}`,
        );
      }
      console.log(result.output.trimEnd());
    }
  } finally {
    limits.disconnect();
    api.child.kill("SIGTERM");
    await api.done;
  }
}
try {
  await admin.connect();
  const template = `${run}_template`;
  await database(template);
  const migrated = await start(
    "pnpm",
    ["--filter", "@portalflow/database", "migrate"],
    { DATABASE_URL: address(template) },
  ).done;
  if (migrated.code) throw new Error(migrated.output);
  // Roomy free plan, so tests about chatbots and messages are not about plan limits.
  const seed = new pg.Client({ connectionString: address(template) });
  await seed.connect();
  await seed.query(
    `INSERT INTO "SubscriptionPlan" (id, name, "monthlyPaise", "yearlyPaise", "maxNumbers", "maxMembers", "maxContacts", "maxBots", "monthlyMessages", "isDefault", "updatedAt")
     VALUES (gen_random_uuid(), 'TEST FREE', 0, 0, 1, 3, 1000, 25, 1000, true, now())`,
  );
  await seed.end();
  for (let index = 0; index < lanes; index++)
    await database(`${run}_${index}`, template);
  await Promise.all(Array.from({ length: lanes }, (_, index) => lane(index)));
} catch (error) {
  failed = true;
  console.error(error instanceof Error ? error.message : error);
} finally {
  for (const child of children) child.kill("SIGTERM");
  // Only the temporary databases this run created.
  for (const name of created)
    await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  await admin.end();
}
console.log(
  failed ? "\nINTEGRATION TESTS FAILED" : "\nAll integration tests passed",
);
process.exitCode = failed ? 1 : 0;
