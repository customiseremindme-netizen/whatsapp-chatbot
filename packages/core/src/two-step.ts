import { createHash, createHmac, randomBytes, randomInt } from "node:crypto";
import { sameSecret } from "./secrets";
/** Six-digit codes from any authenticator app (RFC 6238: SHA-1, 30 seconds, 6 digits). */
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function newTwoStepSecret() {
  let bits = "",
    text = "";
  for (const byte of randomBytes(20)) bits += byte.toString(2).padStart(8, "0");
  for (let i = 0; i < bits.length; i += 5)
    text += alphabet[parseInt(bits.slice(i, i + 5), 2)];
  return text;
}
function decode(secret: string) {
  let bits = "";
  for (const letter of secret)
    bits += alphabet.indexOf(letter).toString(2).padStart(5, "0");
  return Buffer.from(
    (bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)),
  );
}
export function twoStepCode(secret: string, step: number) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac("sha1", decode(secret)).update(counter).digest();
  const offset = digest[digest.length - 1]! & 15;
  return String(
    (digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000,
  ).padStart(6, "0");
}
/**
 * The 30-second step a code belongs to, or null when it is wrong. One step either side is
 * accepted because phone clocks drift. A step that was used before is refused.
 */
export function matchingStep(
  secret: string,
  code: string,
  usedStep: number | null,
  now = Date.now(),
) {
  const current = Math.floor(now / 30000);
  for (const step of [current, current - 1, current + 1])
    if (
      step > (usedStep ?? 0) &&
      /^\d{6}$/.test(code) &&
      sameSecret(twoStepCode(secret, step), code)
    )
      return step;
  return null;
}
// Letters and digits that are hard to confuse when copied from paper.
const readable = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const newRecoveryCodes = () =>
  Array.from({ length: 8 }, () => {
    const code = Array.from(
      { length: 10 },
      () => readable[randomInt(readable.length)],
    ).join("");
    return `${code.slice(0, 5)}-${code.slice(5)}`;
  });
export const recoveryCodeHash = (code: string) =>
  createHash("sha256")
    .update(code.toUpperCase().replace(/[^A-Z0-9]/g, ""))
    .digest("hex");
