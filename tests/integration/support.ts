import { createHmac, randomUUID } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";
import { expect } from "vitest";
import type { PrismaClient } from "../../packages/database/src";
export const base = process.env.TEST_API_URL ?? "http://localhost:4000/api/v1";
export const origin = process.env.WEB_ORIGIN ?? "http://localhost:3000";
const created = {
  users: [] as string[],
  tenants: [] as string[],
  emails: [] as string[],
};
export async function cleanup(db: PrismaClient) {
  await db.platformAuditLog.deleteMany({
    where: { actorId: { in: created.users } },
  });
  await db.integrationSetting.deleteMany();
  await db.tenant.deleteMany({ where: { id: { in: created.tenants } } });
  await db.user.deleteMany({ where: { id: { in: created.users } } });
  await db.emailOutbox.deleteMany();
  await db.$disconnect();
}
export class Client {
  cookies = new Map<string, string>();
  tenantId = "";
  userId = "";
  email = "";
  password = "ClientPassword!2026";
  /** Which browser this person appears to use. */
  agent = "";
  async call(path: string, method = "GET", data?: unknown) {
    const res = await fetch(base + path, {
      method,
      headers: {
        Origin: origin,
        "User-Agent": this.agent,
        Cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "),
        "Content-Type": "application/json",
        "X-CSRF-Token": this.cookies.get("pf_csrf") ?? "",
      },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
    for (const value of res.headers.getSetCookie()) {
      const part = value.split(";")[0]!,
        index = part.indexOf("=");
      this.cookies.set(part.slice(0, index), part.slice(index + 1));
    }
    return res;
  }
  /** Call and return the body, failing the test when the status is not the expected one. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async ok(path: string, method = "GET", data?: unknown): Promise<any> {
    const res = await this.call(path, method, data);
    const text = await res.text();
    expect(res.ok, `${method} ${path}: ${res.status} ${text}`).toBe(true);
    return JSON.parse(text);
  }
  /** Call something that must be refused, and return the message a person would read. */
  async refused(status: number, path: string, method = "GET", data?: unknown) {
    const res = await this.call(path, method, data);
    const text = await res.text();
    expect(res.status, text).toBe(status);
    return text;
  }
  async register(workspace = "Shop", template?: string) {
    this.email = `client-${randomUUID()}@example.com`;
    await this.ok("/auth/register", "POST", {
      email: this.email,
      name: "Shop Owner",
      password: this.password,
      workspace,
      template,
    });
    const me = await this.ok("/auth/me");
    this.tenantId = me.tenant.id;
    this.userId = me.user.id;
    created.users.push(this.userId);
    created.tenants.push(this.tenantId);
    return this;
  }
}
/** The same person on another device. */
export function sameAccount(client: Client, agent = "") {
  const other = new Client();
  other.email = client.email;
  other.password = client.password;
  other.agent = agent;
  return other;
}
export const track = (tenantId: string, userId: string) => {
  created.tenants.push(tenantId);
  created.users.push(userId);
};
export async function superAdmin(db: PrismaClient) {
  const admin = await new Client().register("Platform");
  await db.user.update({
    where: { id: admin.userId },
    data: { platformAdmin: true },
  });
  return admin;
}
async function read(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString();
  return text ? (JSON.parse(text) as Record<string, unknown>) : {};
}
export interface Reply {
  status?: number;
  body: unknown;
}
export type Handler = (request: {
  method: string;
  path: string;
  query: URLSearchParams;
  authorization: string;
  body: Record<string, unknown>;
}) => Reply | null | Promise<Reply | null>;
/** Stands in for graph.facebook.com and api.razorpay.com. No test reaches the internet. */
export async function fakeProvider(handler: Handler) {
  const server = createServer((req, res) => {
    void (async () => {
      const url = new URL(req.url!, "http://fake");
      const reply = await handler({
        method: req.method!,
        path: url.pathname,
        query: url.searchParams,
        authorization: req.headers.authorization ?? "",
        body: await read(req),
      });
      res.writeHead(reply?.status ?? (reply ? 200 : 404), {
        "Content-Type": "application/json",
      });
      res.end(JSON.stringify(reply?.body ?? { error: { message: "Unknown" } }));
    })().catch((error: unknown) => {
      res.writeHead(500);
      res.end(String(error));
    });
  });
  await new Promise<void>((resolve) =>
    server.listen(Number(process.env.TEST_PROVIDER_PORT), resolve),
  );
  return () =>
    new Promise<void>((resolve) => {
      server.closeAllConnections();
      server.close(() => resolve());
    });
}
export const sign = (body: string, secret: string) =>
  createHmac("sha256", secret).update(body).digest("hex");
