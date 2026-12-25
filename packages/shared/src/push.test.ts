import { describe, expect, it } from 'vitest';
import { pushEndpointRequestSchema } from './push';

const accepts = (endpoint: string) => pushEndpointRequestSchema.safeParse({ endpoint }).success;

describe('push endpoints', () => {
  it.each([
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://wns2-pn1p.notify.windows.com/w/?token=abc',
    'https://web.push.apple.com/abc',
  ])('accepts %s', (url) => expect(accepts(url)).toBe(true));

  it.each([
    'http://fcm.googleapis.com/fcm/send/abc',
    'https://localhost/abc',
    'https://169.254.169.254/latest',
    'https://fcm.googleapis.com.evil.test/abc',
    'https://evilpush.apple.com.test/abc',
    'https://notpush.apple.com/abc',
    'https://fcm.googleapis.com:8443/abc',
    'https://fcm.googleapis.com@evil.test/abc',
    'not a url',
  ])('refuses %s', (url) => expect(accepts(url)).toBe(false));
});
