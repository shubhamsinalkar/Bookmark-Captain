import { z } from 'zod';
import { timeZoneSchema } from './reminders';

/** Where a notification lands; reminders pick devices by kind (e.g. phone only while commuting). */
export const PUSH_DEVICES = ['phone', 'desktop'] as const;
export type PushDevice = (typeof PUSH_DEVICES)[number];

/**
 * The browsers' own push services. The API sends requests to whatever endpoint a client
 * registers, so anything else is refused: it could point at a private address.
 */
const PUSH_SERVICE_HOSTS = [
  'fcm.googleapis.com',
  'push.services.mozilla.com',
  'notify.windows.com',
  'push.apple.com',
];

function isPushServiceUrl(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const { protocol, hostname, port, username, password } = new URL(value);
  return (
    protocol === 'https:' &&
    port === '' &&
    username === '' &&
    password === '' &&
    PUSH_SERVICE_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`))
  );
}

const pushEndpointSchema = z
  .string()
  .max(2048)
  .refine(isPushServiceUrl, { message: 'Not a known push service' });

/** What `PushSubscription.toJSON()` gives in the browser, plus the kind of device. */
export const pushSubscriptionInputSchema = z.object({
  endpoint: pushEndpointSchema,
  keys: z.object({
    /** An uncompressed P-256 public key: 65 bytes. */
    p256dh: z.string().regex(/^[\w-]{87}=?$/, 'Invalid key'),
    /** 16 random bytes. */
    auth: z.string().regex(/^[\w-]{22}(==)?$/, 'Invalid key'),
  }),
  device: z.enum(PUSH_DEVICES),
});
export type PushSubscriptionInput = z.input<typeof pushSubscriptionInputSchema>;

export const pushEndpointRequestSchema = z.object({ endpoint: pushEndpointSchema });
export type PushEndpointRequest = z.input<typeof pushEndpointRequestSchema>;

export const pushTestRequestSchema = pushEndpointRequestSchema.extend({ timeZone: timeZoneSchema });
export type PushTestRequest = z.input<typeof pushTestRequestSchema>;

export interface PushConfig {
  /** Null when the server has no push keys, i.e. notifications are unavailable. */
  publicKey: string | null;
}

/** The message a push carries, read by `apps/web/public/sw.js`. */
export interface PushMessage {
  title: string;
  body: string;
  /** Opened by a click: a path in the web app, or a bookmark's own address. */
  url: string;
  /** A newer notification with the same tag replaces the older one. */
  tag: string;
  /** Reminders only: where to report what the user did (`reminderActionRequestSchema`). */
  actionUrl?: string;
}
