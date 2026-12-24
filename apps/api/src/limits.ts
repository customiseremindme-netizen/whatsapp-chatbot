import {
  HttpException,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import Redis from "ioredis";
import { config } from "./config";
import { hashToken } from "./security";
export const tooMany = (message: string) => new HttpException({ message }, 429);
/** Counters that slow down guessing, floods and unwanted email. Kept in Redis, so all API processes share them. */
@Injectable()
export class Limits implements OnModuleInit, OnModuleDestroy {
  private readonly redis = new Redis(config.REDIS_URL, {
    maxRetriesPerRequest: 1,
    lazyConnect: true,
  });
  constructor() {
    this.redis.on("error", () =>
      console.error(JSON.stringify({ event: "redis.unavailable" })),
    );
  }
  async onModuleInit() {
    await this.redis.connect();
  }
  onModuleDestroy() {
    this.redis.disconnect();
  }
  /** Count one use and return the total since the first use in this window. */
  async add(name: string, seconds: number) {
    return (await this.redis.eval(
      "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return n",
      1,
      `limit:${name}`,
      seconds,
    )) as number;
  }
  async clear(name: string) {
    await this.redis.del(`limit:${name}`);
  }
  perMinute(bucket: string, id: string) {
    return this.add(`${bucket}:${id}:${Math.floor(Date.now() / 60000)}`, 60);
  }
  private signIn(email: string, ip: string) {
    const account = hashToken(email);
    return { here: `signin:${account}:${ip}`, anywhere: `signin:${account}` };
  }
  /**
   * Slows password guessing for one account: 10 tries from one address in 15 minutes, or 100
   * an hour from everywhere. The first limit alone would not stop someone with many addresses;
   * the second is high, so a stranger cannot easily lock the owner out.
   */
  async signInAttempt(email: string, ip: string) {
    const { here, anywhere } = this.signIn(email, ip);
    const [near, all] = await Promise.all([
      this.add(here, 900),
      this.add(anywhere, 3600),
    ]);
    if (near > 10 || all > 100)
      throw tooMany(
        "Too many tries for this account. Wait 15 minutes, or reset your password.",
      );
  }
  async signedIn(email: string, ip: string) {
    const { here, anywhere } = this.signIn(email, ip);
    await this.redis.del(`limit:${here}`, `limit:${anywhere}`);
  }
}
