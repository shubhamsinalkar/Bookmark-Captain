import { type Database, type PushSubscriptionRow, pushSubscriptions } from '@bc/db';
import { type PushDevice, type PushMessage, type pushSubscriptionInputSchema } from '@bc/shared';
import { and, eq } from 'drizzle-orm';
import type { Logger } from 'pino';
import type { z } from 'zod';
import type { PushResult, PushSender } from './push-sender';

/** The browsers a user turned notifications on in, and sending to them. */
export function createPushService(db: Database, sender: PushSender, logger: Logger) {
  const owned = (userId: string, endpoint: string) =>
    and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, endpoint));

  /** Forgets the subscription when the push service says it is gone. */
  async function deliver(
    target: PushSubscriptionRow,
    message: PushMessage,
    options: { ttlSeconds: number },
  ): Promise<PushResult> {
    const result = await sender.send(target, message, options);
    if (result.status === 'gone') {
      await db.delete(pushSubscriptions).where(owned(target.userId, target.endpoint));
    }
    return result;
  }

  return {
    publicKey: sender.publicKey,

    /** A browser has one subscription, so it belongs to whoever turned it on there last. */
    async subscribe(userId: string, input: z.output<typeof pushSubscriptionInputSchema>) {
      const values = {
        userId,
        p256dh: input.keys.p256dh,
        auth: input.keys.auth,
        device: input.device,
      };
      await db
        .insert(pushSubscriptions)
        .values({ endpoint: input.endpoint, ...values })
        .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: values });
    },

    async unsubscribe(userId: string, endpoint: string): Promise<void> {
      await db.delete(pushSubscriptions).where(owned(userId, endpoint));
    },

    /** Returns null when the user has no such subscription. */
    async sendToDevice(
      userId: string,
      endpoint: string,
      message: PushMessage,
      options: { ttlSeconds: number },
    ): Promise<PushResult | null> {
      const [target] = await db
        .select()
        .from(pushSubscriptions)
        .where(owned(userId, endpoint))
        .limit(1);
      return target ? deliver(target, message, options) : null;
    },

    /**
     * Sends to the user's devices of the preferred kind, or to all of them when there is no
     * preference or no such device. Returns how many it reached.
     */
    async sendToUser(
      userId: string,
      message: PushMessage,
      { prefer, ...options }: { ttlSeconds: number; prefer: PushDevice | null },
    ): Promise<number> {
      const all = await db
        .select()
        .from(pushSubscriptions)
        .where(eq(pushSubscriptions.userId, userId));
      const preferred = all.filter((target) => target.device === prefer);
      const results = await Promise.all(
        (preferred.length > 0 ? preferred : all).map(async (target) => {
          const result = await deliver(target, message, options);
          if (result.status === 'failed') {
            logger.warn({ err: result.error, userId }, 'Notification failed');
          }
          return result;
        }),
      );
      return results.filter((result) => result.status === 'sent').length;
    },
  };
}

export type PushService = ReturnType<typeof createPushService>;
