export const rupees = (paise: number) =>
  (paise / 100).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: paise % 100 ? 2 : 0,
  });
export const count = (value: number) => value.toLocaleString("en-IN");
/** "1 chatbot", "5 chatbots", "1,000 contacts". */
export const plural = (value: number, one: string, many: string) =>
  `${count(value)} ${value === 1 ? one : many}`;
export const day = (value: string | null, timeZone?: string) =>
  value
    ? new Date(value).toLocaleDateString("en-IN", {
        dateStyle: "medium",
        timeZone,
      })
    : "";
export const time = (value: string | null, timeZone?: string) =>
  value
    ? new Date(value).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone,
      })
    : "";
export const message = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong. Try again.";
const date = (value: string | Date, timeZone?: string) =>
  new Date(value).toLocaleDateString("en-CA", { timeZone });
export const clock = (value: string, timeZone?: string) =>
  new Date(value).toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  });
/** "Today", "Yesterday" or the date, on the calendar of the business. */
export function dayName(value: string, timeZone?: string) {
  const own = date(value, timeZone);
  if (own === date(new Date(), timeZone)) return "Today";
  if (own === date(new Date(Date.now() - 86400000), timeZone))
    return "Yesterday";
  return day(value, timeZone);
}
/** For lists: the time for today, otherwise the day. */
export function when(value: string, timeZone?: string) {
  const name = dayName(value, timeZone);
  return name === "Today" ? clock(value, timeZone) : name;
}
/** "98765 43210" and "+91 98765-43210" both become "+919876543210". */
export function fullNumber(typed: string) {
  const number = typed.replace(/[\s().-]/g, "").replace(/^00/, "+");
  return /^0?[6-9]\d{9}$/.test(number)
    ? `+91${number.slice(-10)}`
    : /^91[6-9]\d{9}$/.test(number)
      ? `+${number}`
      : number;
}
