import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
export const opaqueToken = () => randomBytes(32).toString("hex");
export const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export function verifyCsrf(value: unknown, stored: string) {
  if (
    typeof value !== "string" ||
    value.length !== 64 ||
    !timingSafeEqual(Buffer.from(hashToken(value)), Buffer.from(stored))
  )
    throw new ForbiddenException("Invalid CSRF token");
}
export function requireActive(expiresAt: Date, revokedAt: Date | null) {
  if (revokedAt || expiresAt <= new Date())
    throw new UnauthorizedException("Session expired");
}
/** A name people recognise in their list of devices, for example "Chrome on Android". */
export function deviceName(userAgent: unknown) {
  if (typeof userAgent !== "string" || !userAgent) return "Unknown device";
  const pick = (names: Array<[RegExp, string]>) =>
    names.find(([pattern]) => pattern.test(userAgent))?.[1];
  const browser = pick([
      [/Edg(e|A|iOS)?\//, "Edge"],
      [/OPR\/|Opera/, "Opera"],
      [/SamsungBrowser\//, "Samsung Internet"],
      [/Firefox\/|FxiOS\//, "Firefox"],
      [/Chrome\/|CriOS\//, "Chrome"],
      [/Safari\//, "Safari"],
    ]),
    system = pick([
      [/iPhone/, "iPhone"],
      [/iPad/, "iPad"],
      [/Android/, "Android"],
      [/Windows/, "Windows"],
      [/CrOS/, "Chromebook"],
      [/Macintosh|Mac OS/, "Mac"],
      [/Linux/, "Linux"],
    ]);
  return browser && system ? `${browser} on ${system}` : "Unknown device";
}
