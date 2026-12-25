import { pushSubscriptions } from '@bc/db';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { PushResult, PushSender } from '../src/modules/push/push-sender';
import { createApiToken, createTestHarness, signIn } from './harness';

const harness = createTestHarness();
beforeEach(() => harness.reset());
afterAll(() => harness.close());

const endpoint = 'https://fcm.googleapis.com/fcm/send/device-1';
const subscription = {
  endpoint,
  keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) },
  device: 'phone',
};

function createApp(result: PushResult = { status: 'sent' }) {
  const sent: Parameters<PushSender['send']>[] = [];
  const { app } = harness.createAppWithContext({}, null, {
    publicKey: 'public-key',
    send: (...args) => {
      sent.push(args);
      return Promise.resolve(result);
    },
  });
  return { app, sent };
}

describe('push notifications', () => {
  it('sends a test only to the device that asked', async () => {
    const { app, sent } = createApp();
    const { agent } = await signIn(app);
    await agent.post('/push/subscriptions').send(subscription).expect(204);
    await agent
      .post('/push/subscriptions')
      .send({ ...subscription, endpoint: `${endpoint}-other`, device: 'desktop' })
      .expect(204);

    await agent.post('/push/test').send({ endpoint, timeZone: 'UTC' }).expect(204);

    expect(sent).toHaveLength(1);
    expect(sent[0]![0]).toMatchObject({ endpoint, device: 'phone' });
    expect(sent[0]![1]).toMatchObject({ url: '/inbox' });
  });

  it('keeps one row per browser, owned by whoever subscribed last', async () => {
    const { app } = createApp();
    const ada = await signIn(app, 'ada@example.com');
    const bob = await signIn(app, 'bob@example.com');
    await ada.agent.post('/push/subscriptions').send(subscription).expect(204);
    await bob.agent.post('/push/subscriptions').send(subscription).expect(204);

    const rows = await harness.db.select().from(pushSubscriptions);
    expect(rows.map((row) => row.userId)).toEqual([bob.userId]);
    await ada.agent.post('/push/test').send({ endpoint, timeZone: 'UTC' }).expect(404);
    // Someone else's subscription can't be removed either.
    await ada.agent.post('/push/subscriptions/remove').send({ endpoint }).expect(204);
    expect(await harness.db.$count(pushSubscriptions)).toBe(1);
  });

  it('stops after unsubscribing', async () => {
    const { app, sent } = createApp();
    const { agent } = await signIn(app);
    await agent.post('/push/subscriptions').send(subscription).expect(204);
    await agent.post('/push/subscriptions/remove').send({ endpoint }).expect(204);
    await agent.post('/push/test').send({ endpoint, timeZone: 'UTC' }).expect(404);
    expect(sent).toHaveLength(0);
  });

  it('forgets a subscription the push service says is gone', async () => {
    const { app } = createApp({ status: 'gone' });
    const { agent } = await signIn(app);
    await agent.post('/push/subscriptions').send(subscription).expect(204);
    await agent.post('/push/test').send({ endpoint, timeZone: 'UTC' }).expect(404);
    expect(await harness.db.$count(pushSubscriptions)).toBe(0);
  });

  it('keeps the subscription after a temporary failure', async () => {
    const { app } = createApp({ status: 'failed', error: new Error('down') });
    const { agent } = await signIn(app);
    await agent.post('/push/subscriptions').send(subscription).expect(204);
    await agent.post('/push/test').send({ endpoint, timeZone: 'UTC' }).expect(503);
    expect(await harness.db.$count(pushSubscriptions)).toBe(1);
  });

  it('refuses endpoints that are not push services', async () => {
    const { app } = createApp();
    const { agent } = await signIn(app);
    const res = await agent
      .post('/push/subscriptions')
      .send({ ...subscription, endpoint: 'https://localhost/internal' })
      .expect(400);
    expect(res.body.error.code).toBe('validation_error');
  });

  it('needs a browser session', async () => {
    const { app } = createApp();
    await request(app).get('/push/config').expect(401);
    const { token } = await createApiToken(app);
    await request(app).get('/push/config').auth(token, { type: 'bearer' }).expect(403);
  });

  it('reports that it is unavailable without keys', async () => {
    const app = harness.createApp();
    const { agent } = await signIn(app);
    expect((await agent.get('/push/config').expect(200)).body).toEqual({ publicKey: null });
    await agent.post('/push/subscriptions').send(subscription).expect(503);
  });
});
