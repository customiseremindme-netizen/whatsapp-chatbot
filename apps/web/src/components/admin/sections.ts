/** The parts of the super admin panel, in groups. The id is part of the address: /admin?tab=plans */
export const groups = [
  [["overview", "Overview"]],
  [
    ["clients", "Clients"],
    ["people", "People"],
  ],
  [
    ["payments", "Payments"],
    ["plans", "Plans"],
    ["packs", "Message packs"],
  ],
  [
    ["razorpay", "Payment setup"],
    ["whatsapp", "WhatsApp setup"],
    ["look", "Name and colours"],
  ],
  [["history", "History"]],
] as const;
export type Section = (typeof groups)[number][number][0];
const all = groups.flat() as readonly (readonly [Section, string])[];
export const sectionName = (id: Section) =>
  all.find(([section]) => section === id)![1];
export const isSection = (id: string | null): id is Section =>
  all.some(([section]) => section === id);
export const sectionLink = (id: Section) =>
  id === "overview" ? "/admin" : `/admin?tab=${id}`;
