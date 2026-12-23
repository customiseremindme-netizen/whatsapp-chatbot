export const rupees = (paise: number) =>
  (paise / 100).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: paise % 100 ? 2 : 0,
  });
export const count = (value: number) => value.toLocaleString("en-IN");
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
