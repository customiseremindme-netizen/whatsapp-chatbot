import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  assertEncryptionKey,
  decryptSecret,
  DEVELOPMENT_ENCRYPTION_KEY,
  encryptSecret,
  paymentMode,
  validSignature,
} from "../../packages/core/src";
const key = "ab".repeat(32);
beforeEach(() => void vi.stubEnv("ENCRYPTION_KEY", key));
afterEach(() => void vi.unstubAllEnvs());
describe("saved keys", () => {
  it("are unreadable in the database and different every time", () => {
    const first = encryptSecret("EAA-token", "connection:1"),
      second = encryptSecret("EAA-token", "connection:1");
    expect(first).not.toContain("EAA-token");
    expect(first).not.toBe(second);
    expect(decryptSecret(first, "connection:1")).toBe("EAA-token");
  });
  it("cannot be moved to another record, changed, or read with another key", () => {
    const saved = encryptSecret("EAA-token", "connection:1");
    expect(() => decryptSecret(saved, "connection:2")).toThrow();
    const parts = saved.split(".");
    parts[3] = Buffer.from("EAA-other").toString("base64url");
    expect(() => decryptSecret(parts.join("."), "connection:1")).toThrow();
    vi.stubEnv("ENCRYPTION_KEY", "cd".repeat(32));
    expect(() => decryptSecret(saved, "connection:1")).toThrow();
  });
  it("need a private key on a live website", () => {
    vi.stubEnv("ENCRYPTION_KEY", DEVELOPMENT_ENCRYPTION_KEY);
    expect(() => assertEncryptionKey()).not.toThrow();
    vi.stubEnv("NODE_ENV", "production");
    expect(() => assertEncryptionKey()).toThrow("private");
    vi.stubEnv("ENCRYPTION_KEY", "too-short");
    expect(() => assertEncryptionKey()).toThrow("64");
  });
});
describe("messages from Meta and Razorpay", () => {
  const body = Buffer.from('{"event":"subscription.charged"}');
  const sign = (secret: string) =>
    createHmac("sha256", secret).update(body).digest("hex");
  it("are accepted only with the right signature for the exact content", () => {
    expect(validSignature(body, sign("secret"), "secret")).toBe(true);
    expect(validSignature(body, sign("guess"), "secret")).toBe(false);
    expect(
      validSignature(Buffer.concat([body, body]), sign("secret"), "secret"),
    ).toBe(false);
  });
  it("are refused without a signature or without a saved secret", () => {
    for (const signature of [undefined, "", "abc", ["a"], sign("secret") + "0"])
      expect(validSignature(body, signature, "secret")).toBe(false);
    expect(validSignature(body, sign(""), "")).toBe(false);
  });
});
describe("pretend payments", () => {
  const db = (saved: number) =>
    ({ integrationSetting: { count: async () => saved } }) as never;
  it("exist only on a test computer", async () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(await paymentMode(db(0))).toBe("MOCK");
    vi.stubEnv("NODE_ENV", "production");
    expect(await paymentMode(db(0))).toBe("NONE");
    expect(await paymentMode(db(1))).toBe("RAZORPAY");
  });
});
