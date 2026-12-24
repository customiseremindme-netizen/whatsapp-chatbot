// Fills a new trial with clients, chats, leads and payments, through the same API that the
// website uses. A trial that already has them is left as it is.
const api = "http://localhost:4000/api/v1",
  password = process.env.SEED_PASSWORD;
function person(email) {
  const cookies = new Map();
  const call = async (method, path, body) => {
    const response = await fetch(api + path, {
      method,
      headers: {
        Origin: process.env.WEB_ORIGIN,
        "Content-Type": "application/json",
        Cookie: [...cookies].map((pair) => pair.join("=")).join("; "),
        "X-CSRF-Token": cookies.get("pf_csrf") ?? "",
      },
      body: body && JSON.stringify(body),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(cookie);
      cookies.set(name, value);
    }
    const answer = await response.json().catch(() => null);
    if (!response.ok)
      throw new Error(
        `${method} ${path}: ${response.status} ${JSON.stringify(answer)}`,
      );
    return answer;
  };
  return {
    get: (path) => call("GET", path),
    post: (path, body = {}) => call("POST", path, body),
    signIn: () => call("POST", "/auth/login", { email, password }),
  };
}
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

const client = person("owner@lotus.example"),
  admin = person("admin@portalflow.example");
try {
  await Promise.all([client.signIn(), admin.signIn()]);
} catch {
  console.log("The passwords were changed, so the samples were added before.");
  process.exit();
}
const [{ id }] = await client.get("/bots"),
  bot = await client.get(`/bots/${id}`);
if (bot.publishedVersion) {
  console.log("The samples are already there.");
  process.exit();
}

// Other clients of the owner, so the super admin panel has something to show.
const plans = await admin.get("/admin/plans"),
  plan = (name) => plans.find((one) => one.name === name);
const pays = (tenantId, name, reference) =>
  admin.post(`/admin/tenants/${tenantId}/payments`, {
    planId: plan(name).id,
    interval: "MONTHLY",
    basePaise: plan(name).monthlyPaise,
    reference,
  });
const cedar = await admin.get("/admin/tenants?search=Cedar%20Services");
await pays(cedar.items[0].id, "GROWTH", "Sample: bank transfer");
const kitchen = await admin.post("/admin/tenants", {
  workspaceName: "Spice Route Kitchen",
  ownerName: "Meera Nair",
  ownerEmail: "owner@spiceroute.example",
});
await pays(kitchen.id, "STARTER", "Sample: cash");
await admin.post("/admin/tenants", {
  workspaceName: "Smile Care Dental",
  ownerName: "Rohan Iyer",
  ownerEmail: "owner@smilecare.example",
});

// Customers write to the client's chatbot, which answers by itself. The numbers belong to nobody.
await client.post(`/bots/${id}/publish`, { revision: bot.revision });
const write = (phone, text) =>
  client.post("/whatsapp/mock/inbound", {
    externalId: crypto.randomUUID(),
    phone,
    text,
  });
const customers = {
  "+910000011101": [
    "Hi, can I get a price for boxes?",
    "Ananya Sharma",
    "Printed cartons, 5 ply",
    "500",
  ],
  "+910000011102": [
    "Hello",
    "Rahul Verma",
    "Cotton tote bags with our logo",
    "120",
  ],
  "+910000011103": ["Do you make wedding cards?", "Farida Khan"],
  "+910000011104": ["Good morning", "Karthik", "Visiting cards", "1000"],
  "+910000011105": ["Price list please", "Vikram Rao", "Office chairs"],
  "+910000011106": ["Hi"],
};
for (const turn of [0, 1, 2, 3]) {
  await Promise.all(
    Object.entries(customers).map(
      ([phone, lines]) => lines[turn] && write(phone, lines[turn]),
    ),
  );
  await pause(2500);
}
const chats = await client.get("/conversations?limit=50"),
  chat = (phone) => chats.items.find((one) => one.contact.phone === phone).id;
await client.post(`/conversations/${chat("+910000011101")}/messages`, {
  text: "Thank you, Ananya. 500 printed cartons cost ₹21 each. We can deliver in 6 days. Shall I send the quotation?",
  idempotencyKey: crypto.randomUUID(),
});
await client.post(`/conversations/${chat("+910000011101")}/notes`, {
  text: "Wants delivery before Friday. Give the repeat-customer rate.",
});
await client.post(`/conversations/${chat("+910000011105")}/takeover`);
await write("+910000011105", "About 40 chairs. Can someone call me?");
console.log("Added sample clients, chats, leads and payments.");
