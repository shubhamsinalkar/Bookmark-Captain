import type { PushMessage } from '@bc/shared';
import { sendNotification, WebPushError } from 'web-push';
import type { Env } from '../../config/env';

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** `gone`: the browser unsubscribed or was reset, so the subscription will never work again. */
export type PushResult =
  { status: 'sent' } | { status: 'gone' } | { status: 'failed'; error: unknown };

export interface PushSender {
  publicKey: string;
  send(
    target: PushTarget,
    message: PushMessage,
    options: { ttlSeconds: number },
  ): Promise<PushResult>;
}

const SEND_TIMEOUT_MS = 10_000;

/** Null without VAPID keys: notifications are then unavailable. */
export function pushSenderFromEnv(env: Env): PushSender | null {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey } = env;
  if (!publicKey || !privateKey) return null;

  // Tells push services who is sending. It must be https or mailto, which localhost isn't.
  const subject = env.WEB_URL.startsWith('https://') ? env.WEB_URL : 'mailto:dev@example.com';

  return {
    publicKey,
    async send(target, message, { ttlSeconds }) {
      try {
        await sendNotification(
          { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
          JSON.stringify(message),
          {
            vapidDetails: { subject, publicKey, privateKey },
            TTL: ttlSeconds,
            // The default may be held back until a sleeping phone is next used.
            urgency: 'high',
            timeout: SEND_TIMEOUT_MS,
          },
        );
        return { status: 'sent' };
      } catch (error) {
        if (
          error instanceof WebPushError &&
          (error.statusCode === 404 || error.statusCode === 410)
        ) {
          return { status: 'gone' };
        }
        return { status: 'failed', error };
      }
    },
  };
}
