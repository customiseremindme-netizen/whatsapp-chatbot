import type { PrismaClient } from "@portalflow/database";
/**
 * First start only: a fresh installation gets an editable catalogue so the panel is usable
 * immediately. An installation that already has plans or packs is never changed.
 */
export async function ensureCatalogue(db: PrismaClient) {
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(724092)`;
    if (!(await tx.subscriptionPlan.count()))
      await tx.subscriptionPlan.createMany({
        data: [
          {
            name: "FREE",
            description:
              "Start free with WhatsApp's own monthly allowance. No card needed.",
            monthlyPaise: 0,
            yearlyPaise: 0,
            maxNumbers: 1,
            maxMembers: 1,
            maxContacts: 250,
            maxBots: 1,
            monthlyMessages: 1000,
            isDefault: true,
          },
          {
            name: "STARTER",
            description: "For a single shop or freelancer.",
            monthlyPaise: 99900,
            yearlyPaise: 999000,
            maxNumbers: 1,
            maxMembers: 1,
            maxContacts: 1000,
            maxBots: 5,
            monthlyMessages: 5000,
          },
          {
            name: "GROWTH",
            description: "For a small team answering customers together.",
            monthlyPaise: 249900,
            yearlyPaise: 2499000,
            maxNumbers: 1,
            maxMembers: 3,
            maxContacts: 5000,
            maxBots: 15,
            monthlyMessages: 20000,
          },
          {
            name: "BUSINESS",
            description: "For several numbers and a larger team.",
            monthlyPaise: 599900,
            yearlyPaise: 5999000,
            maxNumbers: 3,
            maxMembers: 10,
            maxContacts: 25000,
            maxBots: 50,
            monthlyMessages: 75000,
          },
        ].map((plan, i) => ({ ...plan, createdAt: new Date(Date.now() + i) })),
      });
    if (!(await tx.messagePack.count()))
      await tx.messagePack.createMany({
        data: [
          { name: "1,000 extra messages", messages: 1000, pricePaise: 19900 },
          { name: "5,000 extra messages", messages: 5000, pricePaise: 89900 },
          {
            name: "25,000 extra messages",
            messages: 25000,
            pricePaise: 399900,
          },
        ].map((pack, i) => ({ ...pack, createdAt: new Date(Date.now() + i) })),
      });
  });
}
