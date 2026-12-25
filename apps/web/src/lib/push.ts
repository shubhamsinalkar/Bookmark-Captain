import type {
  PushConfig,
  PushDevice,
  PushEndpointRequest,
  PushSubscriptionInput,
  PushTestRequest,
  ReminderSettings,
} from '@bc/shared';
import { apiFetch } from './api/client';

export type PushState =
  | { kind: 'unsupported' | 'insecure' | 'unavailable' | 'blocked' | 'off' }
  | { kind: 'on'; endpoint: string };

function currentDevice(): PushDevice {
  return /android|iphone|ipad|mobile/i.test(navigator.userAgent) ? 'phone' : 'desktop';
}

/** The browser's subscription, if notifications were turned on here. */
async function currentSubscription(): Promise<PushSubscription | null> {
  if (!('serviceWorker' in navigator)) return null;
  const registration = await navigator.serviceWorker.getRegistration('/');
  return (await registration?.pushManager?.getSubscription()) ?? null;
}

async function register(subscription: PushSubscription): Promise<PushState> {
  const { endpoint, keys } = subscription.toJSON();
  const json = { endpoint, keys, device: currentDevice() } as PushSubscriptionInput;
  await apiFetch<void>('/push/subscriptions', { method: 'POST', json });
  return { kind: 'on', endpoint: subscription.endpoint };
}

export async function getPushState(): Promise<PushState> {
  if (!window.isSecureContext) return { kind: 'insecure' };
  if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) {
    return { kind: 'unsupported' };
  }
  const { publicKey } = await apiFetch<PushConfig>('/push/config');
  if (!publicKey) return { kind: 'unavailable' };
  if (Notification.permission === 'denied') return { kind: 'blocked' };
  const subscription = await currentSubscription();
  // Registering again is harmless, and repairs a subscription the server forgot.
  return subscription ? register(subscription) : { kind: 'off' };
}

/** Call from a click: browsers only show the permission question in response to one. */
export async function turnOnPush(): Promise<PushState> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return { kind: permission === 'denied' ? 'blocked' : 'off' };

  const { publicKey } = await apiFetch<PushConfig>('/push/config');
  if (!publicKey) return { kind: 'unavailable' };
  await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
  const { pushManager } = await navigator.serviceWorker.ready;
  // A subscription made with other server keys can't be reused.
  await (await pushManager.getSubscription())?.unsubscribe();
  const state = await register(
    await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey }),
  );
  // Reminders need saved times and a time zone; the first device saves the defaults.
  await saveReminderSettings(await getReminderSettings());
  return state;
}

export async function turnOffPush(): Promise<PushState> {
  const subscription = await currentSubscription();
  if (subscription) {
    const json: PushEndpointRequest = { endpoint: subscription.endpoint };
    // Unsubscribing in the browser is what stops notifications, so do it even when offline.
    await Promise.allSettled([
      apiFetch<void>('/push/subscriptions/remove', { method: 'POST', json }),
      subscription.unsubscribe(),
    ]);
  }
  return { kind: 'off' };
}

export function sendTestPush(endpoint: string): Promise<void> {
  const json: PushTestRequest = { endpoint, timeZone: browserTimeZone() };
  return apiFetch<void>('/push/test', { method: 'POST', json });
}

export function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function getReminderSettings(): Promise<ReminderSettings> {
  const query = new URLSearchParams({ timeZone: browserTimeZone() });
  return apiFetch<ReminderSettings>(`/reminders/settings?${query}`);
}

export function saveReminderSettings(json: ReminderSettings): Promise<ReminderSettings> {
  return apiFetch<ReminderSettings>('/reminders/settings', { method: 'PUT', json });
}
