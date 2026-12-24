/** Slips that people make in the last part of an email address, and what they meant. */
const slips: Record<string, string> = {
  "gmail.com": "gmial gmal gmai gamil gnail gmaill gmail.co gmail.con gmail.cm",
  "yahoo.com": "yaho yahooo yhoo yahoo.co yahoo.con",
  "yahoo.co.in": "yaho.co.in yahoo.con.in yahoo.co.n",
  "hotmail.com": "hotmial hotmal hotmai hotmail.co hotmail.con",
  "outlook.com": "outlok outloo outllok outlook.co outlook.con",
  "rediffmail.com": "redifmail rediffmial rediffmail.co rediffmail.con",
};
const meant = new Map(
  Object.entries(slips).flatMap(([domain, list]) =>
    list
      .split(" ")
      .map((slip) => [slip.includes(".") ? slip : `${slip}.com`, domain]),
  ),
);
/** The address with its last part corrected, or null when nothing looks wrong. */
export function correctedEmail(email: string) {
  const [name, domain = ""] = email.trim().toLowerCase().split("@");
  const right = meant.get(domain);
  return name && right ? `${name}@${right}` : null;
}
