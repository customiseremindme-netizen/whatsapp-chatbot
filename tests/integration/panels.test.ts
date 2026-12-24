import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabase } from "../../packages/database/src";
import { cleanup, Client, superAdmin } from "./support";
const db = createDatabase(),
  shop = new Client(),
  other = new Client(),
  name = `Lotus ${randomUUID()}`;
let admin: Client;
afterAll(() => cleanup(db));
beforeAll(async () => {
  await shop.register(name);
  await other.register("Cedar");
  admin = await superAdmin(db);
});
describe.sequential("the history of the super admin", () => {
  const history = (query: string) =>
    admin.ok(`/admin/audit-logs?limit=50&${query}`);
  it("says who did what to whom, by topic and by client", async () => {
    const status = (client: Client, suspended: boolean) =>
      admin.ok(`/admin/tenants/${client.tenantId}/status`, "PATCH", {
        suspended,
        reason: "Asked for a break",
      });
    await status(shop, true);
    await status(shop, false);
    await status(other, true);
    await status(other, false);
    await admin.ok(`/admin/tenants/${shop.tenantId}/credits`, "POST", {
      messages: 50,
      reason: "Welcome gift",
    });
    const about = await history(`search=${encodeURIComponent(name)}`);
    expect(about.items.map((item: { action: string }) => item.action)).toEqual([
      "messages.adjusted",
      "tenant.reactivated",
      "tenant.suspended",
    ]);
    expect(about.items[0]).toMatchObject({
      actorName: "Shop Owner",
      subject: name,
    });
    expect((await history("about=clients")).total).toBe(4);
    expect((await history("about=access")).total).toBe(1);
    expect((await history("about=prices")).total).toBe(0);
    await admin.refused(400, "/admin/audit-logs?about=everything");
    // A suspended client is signed out, and signs in again afterwards.
    for (const client of [shop, other]) {
      await client.refused(401, "/tenants/overview");
      await client.ok("/auth/login", "POST", {
        email: client.email,
        password: client.password,
      });
    }
    await shop.refused(403, "/admin/audit-logs");
  });
});
describe.sequential("what waits for the team of a client", () => {
  async function chat(
    client: Client,
    phone: string,
    data: { humanTakeover?: boolean; unread?: boolean; status?: "CLOSED" },
  ) {
    const { tenantId } = client;
    const contact = await db.contact.create({
      data: { tenantId, name: `Customer ${phone}`, phone },
    });
    return db.conversation.create({
      data: { tenantId, contactId: contact.id, unread: false, ...data },
    });
  }
  it("lists only open chats where a person has to answer", async () => {
    const waiting = await chat(shop, "+919876500001", {
      humanTakeover: true,
      unread: true,
    });
    await chat(shop, "+919876500002", { unread: true });
    await chat(shop, "+919876500003", { humanTakeover: true });
    await chat(shop, "+919876500004", {
      humanTakeover: true,
      unread: true,
      status: "CLOSED",
    });
    await chat(other, "+919876500005", { humanTakeover: true, unread: true });
    const list = await shop.ok("/conversations?waiting=true");
    expect(list.items.map((item: { id: string }) => item.id)).toEqual([
      waiting.id,
    ]);
    expect((await shop.ok("/tenants/overview")).waiting).toBe(1);
    await shop.refused(400, "/conversations?waiting=perhaps");
  });
  it("counts leads by stage and filters them", async () => {
    const { tenantId } = shop;
    const flow = await db.botFlow.create({
      data: { tenantId, name: "Leads", draft: {} },
    });
    const version = await db.botFlowVersion.create({
      data: { tenantId, flowId: flow.id, number: 1, data: {} },
    });
    const conversations = await db.conversation.findMany({
      where: { tenantId },
      orderBy: { createdAt: "asc" },
    });
    for (const [index, status] of (["NEW", "NEW", "WON"] as const).entries()) {
      const { id: conversationId, contactId } = conversations[index]!;
      const { id: executionId } = await db.botExecution.create({
        data: {
          tenantId,
          contactId,
          conversationId,
          flowVersionId: version.id,
          currentNode: "end",
          status: "COMPLETED",
        },
      });
      await db.lead.create({
        data: {
          tenantId,
          contactId,
          conversationId,
          executionId,
          status,
          values: {},
        },
      });
    }
    const all = await shop.ok("/leads");
    expect(all).toMatchObject({ total: 3, stages: { NEW: 2, WON: 1 } });
    // The numbers beside the filter stay complete while one stage is shown.
    expect(await shop.ok("/leads?status=WON")).toMatchObject({
      total: 1,
      stages: { NEW: 2, WON: 1 },
    });
    expect((await shop.ok("/leads?search=0001")).total).toBe(1);
    expect((await shop.ok("/tenants/overview")).newLeads).toBe(2);
    expect((await other.ok("/leads")).total).toBe(0);
  });
});
