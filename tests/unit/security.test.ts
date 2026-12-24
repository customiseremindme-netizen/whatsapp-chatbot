import { describe, it, expect } from "vitest";
import {
  canManage,
  canChangeMember,
  easyToGuess,
  registerSchema,
  tenantSchema,
} from "../../packages/shared/src";
import {
  matchingStep,
  newRecoveryCodes,
  newTwoStepSecret,
  recoveryCodeHash,
  twoStepCode,
} from "../../packages/core/src/two-step";
import {
  deviceName,
  opaqueToken,
  hashToken,
  verifyCsrf,
  requireActive,
} from "../../apps/api/src/security";
describe("role policy", () => {
  it("only owners and admins manage workspaces", () => {
    expect(canManage("OWNER")).toBe(true);
    expect(canManage("ADMIN")).toBe(true);
    for (const role of ["MANAGER", "AGENT", "VIEWER"] as const)
      expect(canManage(role)).toBe(false);
  });
  it("protects owners and prevents administrator escalation", () => {
    expect(canChangeMember("OWNER", "OWNER")).toBe(false);
    expect(canChangeMember("ADMIN", "ADMIN")).toBe(false);
    expect(canChangeMember("ADMIN", "AGENT")).toBe(true);
    expect(canChangeMember("VIEWER", "AGENT")).toBe(false);
  });
});
describe("account validation", () => {
  it("normalizes email and rejects client-controlled roles", () => {
    const input = {
      email: " TEST@example.com ",
      password: "Correct horse battery staple",
      name: "Alice",
      workspace: "Example",
    };
    expect(registerSchema.parse(input).email).toBe("test@example.com");
    expect(
      registerSchema.safeParse({ ...input, platformAdmin: true }).success,
    ).toBe(false);
    expect(
      registerSchema.safeParse({ ...input, password: "short" }).success,
    ).toBe(false);
  });
  it("rejects invalid timezone and unsupported language", () => {
    expect(
      tenantSchema.safeParse({
        name: "Acme",
        timezone: "Mars/Olympus",
        language: "en",
      }).success,
    ).toBe(false);
    expect(
      tenantSchema.safeParse({
        name: "Acme",
        timezone: "Asia/Kolkata",
        language: "ta",
      }).success,
    ).toBe(true);
  });
});
describe("session primitives", () => {
  it("generates unpredictable tokens and stores only hashes", () => {
    const a = opaqueToken(),
      b = opaqueToken();
    expect(a).toHaveLength(64);
    expect(a).not.toBe(b);
    expect(hashToken(a)).not.toBe(a);
  });
  it("rejects absent and incorrect CSRF tokens", () => {
    const token = opaqueToken();
    expect(() => verifyCsrf(token, hashToken(token))).not.toThrow();
    expect(() => verifyCsrf(undefined, hashToken(token))).toThrow();
    expect(() => verifyCsrf(opaqueToken(), hashToken(token))).toThrow();
  });
  it("rejects expired or revoked sessions", () => {
    expect(() => requireActive(new Date(0), null)).toThrow();
    expect(() =>
      requireActive(new Date(Date.now() + 60000), new Date()),
    ).toThrow();
    expect(() =>
      requireActive(new Date(Date.now() + 60000), null),
    ).not.toThrow();
  });
});
describe("easy passwords", () => {
  it.each([
    "password1234",
    "P@ssword2026!",
    "123456789012",
    "qwertyuiop12",
    "aaaaaaaaaaaaaa",
    "abcabcabcabc",
    "whatsapp12345",
    "adminadmin2026",
  ])("refuses %s", (password) => expect(easyToGuess(password)).toBe(true));
  it.each([
    "Correct horse battery staple",
    "my shop opens at nine",
    "Password for Lotus shop",
    "ClientPassword!2026",
  ])("accepts %s", (password) => expect(easyToGuess(password)).toBe(false));
});
describe("two-step codes", () => {
  // Published test values of RFC 6238, so every authenticator app agrees with ours.
  const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
  it.each([
    [59, "287082"],
    [1111111109, "081804"],
    [1234567890, "005924"],
    [20000000000, "353130"],
  ])("matches the standard at %i seconds", (seconds, code) =>
    expect(twoStepCode(secret, Math.floor(seconds / 30))).toBe(code),
  );
  it("allows a slightly wrong phone clock and never the same code twice", () => {
    const now = 1_800_000_000_000,
      step = now / 30000;
    for (const drift of [-1, 0, 1])
      expect(
        matchingStep(secret, twoStepCode(secret, step + drift), null, now),
      ).toBe(step + drift);
    expect(
      matchingStep(secret, twoStepCode(secret, step + 2), null, now),
    ).toBeNull();
    expect(
      matchingStep(secret, twoStepCode(secret, step), step, now),
    ).toBeNull();
    expect(matchingStep(secret, "", null, now)).toBeNull();
  });
  it("creates secrets and recovery codes that differ every time", () => {
    expect(newTwoStepSecret()).toMatch(/^[A-Z2-7]{32}$/);
    expect(newTwoStepSecret()).not.toBe(newTwoStepSecret());
    const codes = newRecoveryCodes();
    expect(new Set(codes).size).toBe(8);
    expect(recoveryCodeHash(codes[0]!)).toBe(
      recoveryCodeHash(codes[0]!.toLowerCase().replace("-", " ")),
    );
  });
});
describe("device names", () => {
  it.each([
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605 Version/19.0 Mobile Safari/604",
      "Safari on iPhone",
    ],
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64) AppleWebKit/537 Chrome/143 Safari/537 Edg/143",
      "Edge on Windows",
    ],
    [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:145.0) Gecko/20100101 Firefox/145.0",
      "Firefox on Mac",
    ],
    ["<script>alert(1)</script>", "Unknown device"],
    [undefined, "Unknown device"],
  ])("reads %s", (agent, name) => expect(deviceName(agent)).toBe(name));
});
