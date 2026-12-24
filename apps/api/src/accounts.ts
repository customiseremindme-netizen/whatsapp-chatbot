import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  Inject,
} from "@nestjs/common";
import { hash, verify, argon2id } from "argon2";
import { Request, Response } from "express";
import { Prisma, TokenPurpose, type User } from "@portalflow/database";
import {
  decryptSecret,
  encryptSecret,
  matchingStep,
  newRecoveryCodes,
  newTwoStepSecret,
  recoveryCodeHash,
} from "@portalflow/core";
import { findTemplate } from "@portalflow/shared";
import { Database } from "./database";
import { config } from "./config";
import { Limits, tooMany } from "./limits";
import {
  deviceName,
  hashToken,
  opaqueToken,
  requireActive,
  verifyCsrf,
} from "./security";
const passwordOptions = {
  type: argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 1,
} as const;
export const passwordHash = (password: string) =>
  hash(password, passwordOptions);
export const passwordMatches = (hashed: string, password: string) =>
  verify(hashed, password);
export const publicUser = {
  id: true,
  email: true,
  name: true,
  emailVerifiedAt: true,
  platformAdmin: true,
  twoStepEnabledAt: true,
} as const;
const twoStepPurpose = (userId: string) => `user:${userId}:two-step`;
const wrongPassword = "That is not your current password.";
@Injectable()
export class Accounts {
  private readonly dummy = passwordHash(opaqueToken());
  constructor(
    @Inject(Database) readonly database: Database,
    @Inject(Limits) private readonly limits: Limits,
  ) {}
  private cookies(
    res: Response,
    access: string,
    refresh: string,
    csrf: string,
  ) {
    const options = {
      httpOnly: true,
      secure: config.COOKIE_SECURE === "true",
      sameSite: "lax" as const,
      path: "/",
    };
    res.cookie("pf_access", access, { ...options, maxAge: 15 * 60 * 1000 });
    res.cookie("pf_refresh", refresh, {
      ...options,
      maxAge: 30 * 86400 * 1000,
      path: "/api/v1/auth",
    });
    res.cookie("pf_csrf", csrf, {
      ...options,
      httpOnly: false,
      maxAge: 30 * 86400 * 1000,
    });
  }
  clear(res: Response) {
    for (const name of ["pf_access", "pf_csrf", "pf_refresh"])
      res.clearCookie(name, {
        httpOnly: name !== "pf_csrf",
        sameSite: "lax",
        secure: config.COOKIE_SECURE === "true",
        path: name === "pf_refresh" ? "/api/v1/auth" : "/",
      });
  }
  private async issue(
    userId: string,
    tenantId: string,
    req: Request,
    res: Response,
  ) {
    const access = opaqueToken(),
      refresh = opaqueToken(),
      csrf = opaqueToken();
    await this.database.db.session.create({
      data: {
        userId,
        tenantId,
        device: deviceName(req.headers["user-agent"]),
        accessHash: hashToken(access),
        refreshHash: hashToken(refresh),
        csrfHash: hashToken(csrf),
        accessExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
        expiresAt: new Date(Date.now() + 30 * 86400 * 1000),
      },
    });
    this.cookies(res, access, refresh, csrf);
  }
  async brand(tx: Prisma.TransactionClient) {
    const saved = await tx.platformConfiguration.findUnique({
      where: { id: "global" },
      select: { brandName: true },
    });
    return saved?.brandName ?? "PortalFlow";
  }
  /** Tells the owner about a change to their account, so a stranger cannot make one unnoticed. */
  private async notice(
    tx: Prisma.TransactionClient,
    user: { email: string },
    subject: (brand: string) => string,
    text: string,
    dedupeKey?: string,
  ) {
    await tx.emailOutbox.createMany({
      data: [
        {
          recipient: user.email,
          subject: subject(await this.brand(tx)),
          text: `${text}\n\nIf this was not you, choose a new password now: ${config.WEB_ORIGIN}/forgot-password`,
          dedupeKey,
        },
      ],
      skipDuplicates: true,
    });
  }
  async register(
    input: {
      name: string;
      email: string;
      password: string;
      workspace: string;
      template?: string;
    },
    req: Request,
    res: Response,
  ) {
    const password = await passwordHash(input.password);
    try {
      const { user, tenant, bot } = await this.database.db.$transaction(
        async (tx) => {
          const user = await tx.user.create({
            data: {
              name: input.name,
              email: input.email,
              passwordHash: password,
            },
          });
          const tenant = await tx.tenant.create({
            data: {
              name: input.workspace,
              memberships: { create: { userId: user.id, role: "OWNER" } },
            },
          });
          await tx.auditLog.create({
            data: {
              tenantId: tenant.id,
              actorId: user.id,
              action: "workspace.created",
            },
          });
          const template = findTemplate(input.template);
          // The chatbot chosen on the website is ready to try at once. It answers real
          // customers only after the owner connects a WhatsApp number.
          const bot =
            template &&
            (await tx.botFlow.create({
              data: {
                tenantId: tenant.id,
                name: template.name,
                draft: template.flow,
                publishedVersion: 1,
                versions: { create: { number: 1, data: template.flow } },
              },
            }));
          await this.addToken(tx, user.id, user.email, "VERIFY_EMAIL");
          return { user, tenant, bot };
        },
      );
      await this.issue(user.id, tenant.id, req, res);
      return { id: user.id, botId: bot?.id ?? null };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        throw new ConflictException("Unable to register this email");
      throw error;
    }
  }
  async login(
    input: { email: string; password: string; code?: string },
    req: Request,
    res: Response,
  ) {
    const { email, password } = input,
      ip = req.ip ?? "";
    await this.limits.signInAttempt(email, ip);
    const user = await this.database.db.user.findUnique({
      where: { email },
      include: {
        memberships: {
          include: { tenant: true },
          orderBy: { createdAt: "asc" },
        },
      },
    });
    const valid = await passwordMatches(
      user?.passwordHash ?? (await this.dummy),
      password,
    );
    if (!user || !valid)
      throw new UnauthorizedException("Invalid email or password");
    if (user.twoStepEnabledAt) {
      if (!input.code)
        throw new UnauthorizedException({
          message: "Enter the 6-digit code from your authenticator app.",
          code: "TWO_STEP_REQUIRED",
        });
      await this.useCode(user, input.code);
    }
    const member = user.memberships.find((m) => !m.tenant.suspendedAt);
    if (!member) throw new ForbiddenException("No active workspace");
    await this.limits.signedIn(email, ip);
    await this.noticeNewDevice(user, deviceName(req.headers["user-agent"]));
    await this.issue(user.id, member.tenantId, req, res);
    return { ok: true };
  }
  private async noticeNewDevice(user: User, device: string) {
    const { db } = this.database;
    const [all, same] = await Promise.all([
      db.session.count({ where: { userId: user.id } }),
      db.session.count({ where: { userId: user.id, device } }),
    ]);
    if (all && !same)
      await this.notice(
        db,
        user,
        (brand) => `New sign-in to your ${brand} account`,
        `Your account was just signed in to with ${device}. If this was you, there is nothing to do.`,
        `new-device:${user.id}:${device}`,
      );
  }
  /** Accepts a code from the phone, or a recovery code. Each one works once. */
  private async useCode(user: User, code: string) {
    const { db } = this.database;
    const wrong = new UnauthorizedException({
      message:
        "That code is not right. Codes change every 30 seconds, so use the newest one.",
      code: "TWO_STEP_REQUIRED",
    });
    // Reaching this point needs the right password, so stay strict about guesses.
    if ((await this.limits.add(`two-step:${user.id}`, 3600)) > 15)
      throw tooMany("Too many wrong codes. Wait an hour and try again.");
    const step = matchingStep(
      decryptSecret(user.twoStepSecret!, twoStepPurpose(user.id)),
      code.replace(/\s/g, ""),
      user.twoStepUsedStep,
    );
    const hashed = recoveryCodeHash(code);
    const used = step
      ? await db.user.updateMany({
          where: {
            id: user.id,
            OR: [{ twoStepUsedStep: null }, { twoStepUsedStep: { lt: step } }],
          },
          data: { twoStepUsedStep: step },
        })
      : await db.user.updateMany({
          where: { id: user.id, recoveryCodes: { has: hashed } },
          data: {
            recoveryCodes: user.recoveryCodes.filter((c) => c !== hashed),
          },
        });
    if (!used.count) throw wrong;
    await this.limits.clear(`two-step:${user.id}`);
  }
  /** Asks for the password again before a change that would let someone take over the account. */
  private async confirmPassword(userId: string, password: string, ip: string) {
    const user = await this.database.db.user.findUniqueOrThrow({
      where: { id: userId },
    });
    await this.limits.signInAttempt(user.email, ip);
    if (!(await passwordMatches(user.passwordHash, password)))
      throw new BadRequestException(wrongPassword);
    await this.limits.signedIn(user.email, ip);
    return user;
  }
  async startTwoStep(userId: string, password: string, ip: string) {
    const user = await this.confirmPassword(userId, password, ip);
    if (user.twoStepEnabledAt)
      throw new ConflictException("Two-step sign-in is already on.");
    const secret = newTwoStepSecret(),
      { db } = this.database;
    await db.user.updateMany({
      where: { id: userId, twoStepEnabledAt: null },
      data: { twoStepSecret: encryptSecret(secret, twoStepPurpose(userId)) },
    });
    const label = encodeURIComponent(`${await this.brand(db)}:${user.email}`),
      issuer = encodeURIComponent(await this.brand(db));
    return {
      secret,
      uri: `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}`,
    };
  }
  async confirmTwoStep(userId: string, sessionId: string, code: string) {
    const { db } = this.database;
    const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.twoStepEnabledAt || !user.twoStepSecret)
      throw new ConflictException("Start the two-step setup again.");
    if ((await this.limits.add(`two-step:${userId}`, 3600)) > 15)
      throw tooMany("Too many wrong codes. Wait an hour and try again.");
    const step = matchingStep(
      decryptSecret(user.twoStepSecret, twoStepPurpose(userId)),
      code.replace(/\s/g, ""),
      null,
    );
    if (!step)
      throw new BadRequestException(
        "That code is not right. Codes change every 30 seconds, so use the newest one.",
      );
    const recoveryCodes = newRecoveryCodes();
    await db.$transaction(async (tx) => {
      const changed = await tx.user.updateMany({
        where: {
          id: userId,
          twoStepEnabledAt: null,
          twoStepSecret: user.twoStepSecret,
        },
        data: {
          twoStepEnabledAt: new Date(),
          twoStepUsedStep: step,
          recoveryCodes: recoveryCodes.map(recoveryCodeHash),
        },
      });
      if (!changed.count)
        throw new ConflictException("Start the two-step setup again.");
      // Anyone signed in with only the password has to sign in again.
      await this.revokeOthers(tx, userId, sessionId);
      await this.notice(
        tx,
        user,
        (brand) => `Two-step sign-in is on for your ${brand} account`,
        "Signing in now needs your password and a code from your phone.",
      );
    });
    await this.limits.clear(`two-step:${userId}`);
    return { recoveryCodes };
  }
  async stopTwoStep(
    userId: string,
    input: { password: string; code: string },
    ip: string,
  ) {
    const user = await this.confirmPassword(userId, input.password, ip);
    if (!user.twoStepEnabledAt) return { ok: true };
    await this.useCode(user, input.code).catch((error: unknown) => {
      // A 401 would look like an ended session to the browser.
      throw error instanceof UnauthorizedException
        ? new BadRequestException(error.message)
        : error;
    });
    await this.database.db.$transaction((tx) => this.clearTwoStep(tx, user));
    return { ok: true };
  }
  async clearTwoStep(tx: Prisma.TransactionClient, user: User) {
    await tx.user.update({
      where: { id: user.id },
      data: {
        twoStepSecret: null,
        twoStepEnabledAt: null,
        twoStepUsedStep: null,
        recoveryCodes: [],
      },
    });
    await this.notice(
      tx,
      user,
      (brand) => `Two-step sign-in is off for your ${brand} account`,
      "Signing in now needs only your password.",
    );
  }
  async revokeOthers(
    tx: Prisma.TransactionClient,
    userId: string,
    sessionId: string,
  ) {
    const { count } = await tx.session.updateMany({
      where: { userId, revokedAt: null, id: { not: sessionId } },
      data: { revokedAt: new Date() },
    });
    return count;
  }
  async changePassword(
    userId: string,
    sessionId: string,
    input: { currentPassword: string; password: string },
    ip: string,
  ) {
    const user = await this.confirmPassword(userId, input.currentPassword, ip),
      next = await passwordHash(input.password);
    await this.database.db.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash: next },
      });
      await this.revokeOthers(tx, userId, sessionId);
      await this.passwordChanged(tx, user);
    });
    return { ok: true };
  }
  private passwordChanged(
    tx: Prisma.TransactionClient,
    user: { email: string },
  ) {
    return this.notice(
      tx,
      user,
      (brand) => `Your ${brand} password was changed`,
      "The password of your account was just changed, and every other device was signed out.",
    );
  }
  async refresh(token: unknown, csrf: unknown, res: Response) {
    if (typeof token !== "string") throw new UnauthorizedException();
    const oldHash = hashToken(token);
    const session = await this.database.db.session.findUnique({
      where: { refreshHash: oldHash },
      include: { tenant: true },
    });
    const renewed = new ConflictException({
      message: "This session was renewed a moment ago.",
      code: "SESSION_RENEWED",
    });
    if (!session) {
      // Two open tabs often renew at the same moment. The other tab already holds the new
      // cookies, so this one only has to repeat its request.
      if (
        await this.database.db.session.count({
          where: {
            previousRefreshHash: oldHash,
            revokedAt: null,
            rotatedAt: { gt: new Date(Date.now() - 10000) },
          },
        })
      )
        throw renewed;
      // Any later use of an old token means it was copied: end the whole session.
      await this.database.db.session.updateMany({
        where: { previousRefreshHash: oldHash, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      this.clear(res);
      throw new UnauthorizedException("Refresh token invalid");
    }
    requireActive(session.expiresAt, session.revokedAt);
    verifyCsrf(csrf, session.csrfHash);
    if (session.tenant.suspendedAt)
      throw new ForbiddenException("Workspace suspended");
    const membership = await this.database.db.tenantMembership.findUnique({
      where: {
        tenantId_userId: { tenantId: session.tenantId, userId: session.userId },
      },
    });
    if (!membership) throw new ForbiddenException();
    const access = opaqueToken(),
      refresh = opaqueToken(),
      nextCsrf = opaqueToken();
    const changed = await this.database.db.session.updateMany({
      where: { id: session.id, refreshHash: oldHash, revokedAt: null },
      data: {
        accessHash: hashToken(access),
        refreshHash: hashToken(refresh),
        previousRefreshHash: oldHash,
        rotatedAt: new Date(),
        csrfHash: hashToken(nextCsrf),
        accessExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });
    if (changed.count !== 1) throw renewed;
    this.cookies(res, access, refresh, nextCsrf);
    return { ok: true };
  }
  /** Super admin adds a client: workspace, owner, and an email to choose their own password. */
  async createClient(
    tx: Prisma.TransactionClient,
    input: { workspaceName: string; ownerName: string; ownerEmail: string },
  ) {
    if (await tx.user.count({ where: { email: input.ownerEmail } }))
      throw new ConflictException(
        "This email already has an account. Use another email address.",
      );
    const user = await tx.user.create({
      data: {
        name: input.ownerName,
        email: input.ownerEmail,
        // Unusable until the owner opens the email and sets a password.
        passwordHash: await passwordHash(opaqueToken()),
      },
    });
    const tenant = await tx.tenant.create({
      data: {
        name: input.workspaceName,
        memberships: { create: { userId: user.id, role: "OWNER" } },
      },
    });
    await tx.auditLog.create({
      data: {
        tenantId: tenant.id,
        actorId: user.id,
        action: "workspace.created",
      },
    });
    await this.addToken(tx, user.id, user.email, "RESET_PASSWORD", {
      subject: `Your ${input.workspaceName} WhatsApp chatbot account is ready`,
      intro: `Hello ${input.ownerName}, your account is ready. Choose your password to sign in:`,
      hours: 7 * 24,
    });
    return tenant;
  }
  async addToken(
    tx: Prisma.TransactionClient,
    userId: string,
    email: string,
    purpose: TokenPurpose,
    welcome?: { subject: string; intro: string; hours: number },
  ) {
    const token = opaqueToken();
    await tx.accountToken.updateMany({
      where: { userId, purpose, usedAt: null },
      data: { usedAt: new Date() },
    });
    await tx.accountToken.create({
      data: {
        userId,
        purpose,
        tokenHash: hashToken(token),
        expiresAt: new Date(
          Date.now() +
            (welcome
              ? welcome.hours * 3600000
              : purpose === "RESET_PASSWORD"
                ? 3600000
                : 86400000),
        ),
      },
    });
    const path =
      purpose === "RESET_PASSWORD" ? "reset-password" : "verify-email";
    const brand = await this.brand(tx);
    await tx.emailOutbox.create({
      data: {
        recipient: email,
        subject:
          welcome?.subject ??
          (purpose === "RESET_PASSWORD"
            ? `Reset your ${brand} password`
            : `Verify your ${brand} email`),
        text: welcome
          ? `${welcome.intro}\n\n${config.WEB_ORIGIN}/${path}#token=${token}\n\nThis link works for 7 days. After that, use "Forgot password" on the sign-in page.`
          : `Open ${config.WEB_ORIGIN}/${path}#token=${token}. If you did not request this, ignore this email.`,
      },
    });
  }
  /**
   * Nobody can use the forms to fill someone's inbox: an address gets at most five emails
   * an hour. Returns false when that limit was reached.
   */
  private async sendToken(email: string, purpose: TokenPurpose) {
    if (
      (await this.limits.add(`mail:${purpose}:${hashToken(email)}`, 3600)) > 5
    )
      return false;
    const user = await this.database.db.user.findUnique({ where: { email } });
    if (user && !(purpose === "VERIFY_EMAIL" && user.emailVerifiedAt))
      await this.database.db.$transaction((tx) =>
        this.addToken(tx, user.id, email, purpose),
      );
    return true;
  }
  /** The answer never tells whether the address has an account. */
  async forgotPassword(email: string) {
    await this.sendToken(email, "RESET_PASSWORD");
    return {
      message:
        "If this address has an account, an email will arrive in a few minutes. Check the spam folder too.",
    };
  }
  async resendVerification(userId: string) {
    const user = await this.database.db.user.findUniqueOrThrow({
      where: { id: userId },
    });
    if (!(await this.sendToken(user.email, "VERIFY_EMAIL")))
      throw tooMany(
        "We already sent several emails. Check your spam folder, or try again in an hour.",
      );
    return { message: `We sent a new email to ${user.email}.` };
  }
  async consumeToken(
    token: string,
    purpose: TokenPurpose,
    ip: string,
    password?: string,
  ) {
    const passwordValue = password ? await passwordHash(password) : undefined;
    const email = await this.database.db.$transaction(async (tx) => {
      const record = await tx.accountToken.findUnique({
        where: { tokenHash: hashToken(token) },
      });
      if (
        !record ||
        record.purpose !== purpose ||
        record.usedAt ||
        record.expiresAt <= new Date()
      )
        throw new BadRequestException("Token is invalid or expired");
      const consumed = await tx.accountToken.updateMany({
        where: { id: record.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      if (consumed.count !== 1)
        throw new BadRequestException("Token already used");
      const user = await tx.user.update({
        where: { id: record.userId },
        data:
          purpose === "VERIFY_EMAIL"
            ? { emailVerifiedAt: new Date() }
            : { passwordHash: passwordValue },
      });
      if (purpose === "RESET_PASSWORD") {
        // The link was opened from the inbox, which proves the address as well. Two-step
        // sign-in from before that may belong to a stranger who signed up with this address.
        if (!user.emailVerifiedAt) {
          await tx.user.update({
            where: { id: user.id },
            data: { emailVerifiedAt: new Date() },
          });
          if (user.twoStepEnabledAt) await this.clearTwoStep(tx, user);
        }
        await tx.session.updateMany({
          where: { userId: record.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await this.passwordChanged(tx, user);
      }
      return user.email;
    });
    // Someone locked out by wrong tries can use the new password at once.
    if (purpose === "RESET_PASSWORD") await this.limits.signedIn(email, ip);
    return { ok: true };
  }
}
