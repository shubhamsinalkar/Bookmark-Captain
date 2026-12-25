import { bookmarks, type NewBookmarkRow, reminders } from '@bc/db';
import { DEFAULT_REMINDER_SLOTS, type PushMessage } from '@bc/shared';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { PushResult } from '../src/modules/push/push-sender';
import { pickBookmark } from '../src/modules/reminders/reminder-picker';
import { createTestHarness, signIn } from './harness';

const harness = createTestHarness();
beforeEach(() => harness.reset());
afterAll(() => harness.close());

const CRON_SECRET = 'test-cron-secret-that-is-long-enough';
const DAY_MS = 24 * 60 * 60 * 1000;
/** Friday 25 December 2026 in India, where the test user lives. */
const at = (time: string, day = 25) => new Date(`2026-12-${day}T${time}:00+05:30`);
const MORNING = at('09:00');
const before = (now: Date, days: number) => new Date(now.getTime() - days * DAY_MS);

function createApp(result: PushResult = { status: 'sent' }) {
  const sent: { endpoint: string; message: PushMessage }[] = [];
  const { app, ctx } = harness.createAppWithContext({ REMINDERS_CRON_SECRET: CRON_SECRET }, null, {
    publicKey: 'public-key',
    send: ({ endpoint }, message) => {
      sent.push({ endpoint: endpoint.split('/').at(-1)!, message });
      return Promise.resolve(result);
    },
  });
  return { app, sent, reminders: ctx.reminders! };
}

/** Signs a user in and turns reminders on for the given devices. */
async function setUp(
  app: Parameters<typeof signIn>[0],
  { email = 'ada@example.com', devices = ['phone'], timeZone = 'Asia/Kolkata' } = {},
) {
  const user = await signIn(app, email);
  for (const device of devices) {
    await user.agent
      .post('/push/subscriptions')
      .send({
        endpoint: `https://fcm.googleapis.com/fcm/send/${device}-${email}`,
        keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) },
        device,
      })
      .expect(204);
  }
  await user.agent
    .put('/reminders/settings')
    .send({ timeZone, slots: DEFAULT_REMINDER_SLOTS })
    .expect(200);
  return user;
}

let counter = 0;
async function addBookmark(userId: string, values: Partial<NewBookmarkRow> = {}) {
  const url = `https://example.com/${++counter}`;
  const [row] = await harness.db
    .insert(bookmarks)
    .values({
      userId,
      platform: 'browser',
      externalId: url,
      url,
      canonicalUrl: url,
      title: `Bookmark ${counter}`,
      savedAt: before(MORNING, 30),
      ...values,
    })
    .returning();
  return row!;
}

describe('picking a bookmark', () => {
  const pick = (userId: string, slot: 'morning' | 'afternoon' | 'evening', now = MORNING) =>
    pickBookmark(harness.db, userId, slot, now);

  it('puts an ended snooze first, then news going stale', async () => {
    const { userId } = await signIn(createApp().app);
    await addBookmark(userId);
    const news = await addBookmark(userId, {
      shelfLife: 'ephemeral',
      savedAt: before(MORNING, 2),
    });
    const snoozed = await addBookmark(userId, { snoozeUntil: before(MORNING, 0.1) });

    expect(await pick(userId, 'morning')).toMatchObject({
      reason: 'snooze',
      bookmark: { id: snoozed.id },
    });
    await harness.db.delete(bookmarks).where(eq(bookmarks.id, snoozed.id));
    expect(await pick(userId, 'morning')).toMatchObject({
      reason: 'fresh',
      bookmark: { id: news.id },
    });
  });

  it('matches the bookmark to the time of day', async () => {
    const { userId } = await signIn(createApp().app);
    const article = await addBookmark(userId, { contentType: 'article', readMinutes: 8 });
    const quick = await addBookmark(userId, { contentType: 'thread', readMinutes: 2 });
    const video = await addBookmark(userId, { contentType: 'video', readMinutes: 12 });
    await addBookmark(userId);

    // Random, so ask more than once.
    for (let i = 0; i < 5; i++) {
      expect((await pick(userId, 'morning'))?.bookmark.id).toBe(article.id);
      expect((await pick(userId, 'afternoon'))?.bookmark.id).toBe(quick.id);
      expect((await pick(userId, 'evening'))?.bookmark.id).toBe(video.id);
    }
  });

  it('falls back to any unread bookmark when none suits the moment', async () => {
    const { userId } = await signIn(createApp().app);
    const only = await addBookmark(userId);
    expect((await pick(userId, 'afternoon'))?.bookmark.id).toBe(only.id);
  });

  it('never picks finished, still snoozed or stale bookmarks, or someone else’s', async () => {
    const { app } = createApp();
    const { userId } = await signIn(app);
    const other = await signIn(app, 'bob@example.com');
    await addBookmark(other.userId);
    await addBookmark(userId, { status: 'done' });
    await addBookmark(userId, { status: 'archived' });
    await addBookmark(userId, { status: 'opened' });
    await addBookmark(userId, { snoozeUntil: at('09:00', 26) });
    await addBookmark(userId, { shelfLife: 'ephemeral', savedAt: before(MORNING, 10) });
    expect(await pick(userId, 'morning')).toBeNull();
  });

  it('leaves a bookmark alone for 14 days after a reminder', async () => {
    const { app, reminders: service } = createApp();
    const { userId } = await setUp(app);
    await addBookmark(userId);
    await service.runDue(MORNING);
    expect(await pick(userId, 'morning', new Date(MORNING.getTime() + 13 * DAY_MS))).toBeNull();
    expect(await pick(userId, 'morning', new Date(MORNING.getTime() + 15 * DAY_MS))).not.toBeNull();
  });
});

describe('sending what is due', () => {
  it('sends each slot once, even when runs overlap', async () => {
    const { app, sent, reminders: service } = createApp();
    const { userId } = await setUp(app);
    for (let i = 0; i < 4; i++) await addBookmark(userId);

    expect(await service.runDue(at('08:30'))).toEqual({ sent: 0, failed: 0 });
    await Promise.all([service.runDue(MORNING), service.runDue(MORNING)]);
    await service.runDue(at('09:30'));
    expect(sent).toHaveLength(1);
    expect(sent[0]!.message.title).toBe('Morning read');
    expect(sent[0]!.message.body).toMatch(/^Bookmark \d+\nSaved 4 weeks ago$/);

    await service.runDue(at('13:30'));
    await service.runDue(at('19:30'));
    expect(sent.map((s) => s.message.title)).toEqual([
      'Morning read',
      'Lunch break',
      'Evening pick',
    ]);
    // Three different bookmarks.
    expect(new Set(sent.map((s) => s.message.url)).size).toBe(3);
  });

  it('follows each user’s own time zone', async () => {
    const { app, sent, reminders: service } = createApp();
    const india = await setUp(app);
    const london = await setUp(app, { email: 'bob@example.com', timeZone: 'Europe/London' });
    await addBookmark(india.userId);
    await addBookmark(london.userId);

    await service.runDue(new Date('2026-12-25T03:30:00Z'));
    expect(sent.map((s) => s.endpoint)).toEqual(['phone-ada@example.com']);
    await service.runDue(new Date('2026-12-25T09:00:00Z'));
    expect(sent.map((s) => s.endpoint)).toEqual(['phone-ada@example.com', 'phone-bob@example.com']);
  });

  it('uses the phone while commuting, every device at lunch, and the computer if that is all', async () => {
    const { app, sent, reminders: service } = createApp();
    const both = await setUp(app, { devices: ['phone', 'desktop'] });
    for (let i = 0; i < 2; i++) await addBookmark(both.userId);
    await service.runDue(MORNING);
    expect(sent.splice(0).map((s) => s.endpoint)).toEqual(['phone-ada@example.com']);
    await service.runDue(at('13:30'));
    expect(
      sent
        .splice(0)
        .map((s) => s.endpoint)
        .sort(),
    ).toEqual(['desktop-ada@example.com', 'phone-ada@example.com']);

    const desktopOnly = await setUp(app, { email: 'bob@example.com', devices: ['desktop'] });
    await addBookmark(desktopOnly.userId);
    await service.runDue(MORNING);
    expect(sent.map((s) => s.endpoint)).toEqual(['desktop-bob@example.com']);
  });

  it('tries again later when nothing could be delivered', async () => {
    const down = createApp({ status: 'failed', error: new Error('down') });
    const { userId } = await setUp(down.app);
    await addBookmark(userId);
    expect(await down.reminders.runDue(MORNING)).toEqual({ sent: 0, failed: 1 });

    const up = createApp();
    expect(await up.reminders.runDue(at('09:30'))).toEqual({ sent: 1, failed: 0 });
  });

  it('drops to one a day after three ignored days, until a reminder is used', async () => {
    const { app, sent, reminders: service } = createApp();
    const { agent, userId } = await setUp(app);
    for (let i = 0; i < 8; i++) await addBookmark(userId);
    // Monday to Wednesday, one ignored reminder each day.
    for (const day of [21, 22, 23]) await service.runDue(at('09:00', day));
    sent.length = 0;

    await service.runDue(at('09:00', 24));
    await service.runDue(at('13:30', 24));
    expect(sent).toHaveLength(1);

    const actionUrl = new URL(sent[0]!.message.actionUrl!);
    await agent.post(actionUrl.pathname).send({ action: 'open' }).expect(204);
    await service.runDue(at('09:00', 25));
    await service.runDue(at('13:30', 25));
    expect(sent).toHaveLength(3);
  });
});

describe('the buttons on a reminder', () => {
  async function sendOne() {
    const { app, sent, reminders: service } = createApp();
    const user = await setUp(app);
    const bookmark = await addBookmark(user.userId);
    await service.runDue(MORNING);
    const path = new URL(sent[0]!.message.actionUrl!).pathname;
    const reload = async () =>
      (await harness.db.select().from(bookmarks).where(eq(bookmarks.id, bookmark.id)))[0]!;
    return { app, ...user, path, reload };
  }

  it('Open marks the bookmark as opened', async () => {
    const { agent, path, reload } = await sendOne();
    await agent.post(path).send({ action: 'open' }).expect(204);
    expect((await reload()).status).toBe('opened');
    expect((await harness.db.select().from(reminders))[0]!.actedAt).not.toBeNull();
  });

  it('Tomorrow snoozes it until 9:00 the next day, local time', async () => {
    const { agent, path, reload } = await sendOne();
    await agent.post(path).send({ action: 'tomorrow' }).expect(204);
    const until = (await reload()).snoozeUntil!;
    expect(until.toISOString()).toMatch(/T03:30:00\.000Z$/);
    expect(until.getTime()).toBeGreaterThan(Date.now());
    expect(until.getTime()).toBeLessThan(Date.now() + 2 * DAY_MS);
  });

  it('refuses other users', async () => {
    const { app, path, reload } = await sendOne();
    const { agent } = await signIn(app, 'eve@example.com');
    await agent.post(path).send({ action: 'open' }).expect(404);
    await request(app).post(path).send({ action: 'open' }).expect(401);
    expect((await reload()).status).toBe('unread');
  });
});

describe('settings and access', () => {
  it('returns defaults in the browser’s time zone until something is saved', async () => {
    const { app } = createApp();
    const { agent } = await signIn(app);
    const get = async () => {
      const res = await agent.get('/reminders/settings?timeZone=Asia/Kolkata').expect(200);
      return res.body as unknown;
    };
    expect(await get()).toEqual({ timeZone: 'Asia/Kolkata', slots: DEFAULT_REMINDER_SLOTS });

    const slots = {
      ...DEFAULT_REMINDER_SLOTS,
      morning: { enabled: false, time: '07:30', weekends: true },
    };
    await agent.put('/reminders/settings').send({ timeZone: 'Europe/London', slots }).expect(200);
    expect(await get()).toEqual({ timeZone: 'Europe/London', slots });
  });

  it('runs only for the scheduler', async () => {
    const { app } = createApp();
    const { agent } = await signIn(app);
    await agent.post('/reminders/run').expect(401);
    await request(app).post('/reminders/run').auth('wrong', { type: 'bearer' }).expect(401);
    const res = await request(app)
      .post('/reminders/run')
      .auth(CRON_SECRET, { type: 'bearer' })
      .expect(200);
    expect(res.body).toEqual({ sent: 0, failed: 0 });
  });

  it('shows a real bookmark in the test notification, without recording it', async () => {
    const { app, sent } = createApp();
    const { agent, userId } = await setUp(app);
    const bookmark = await addBookmark(userId);
    await agent
      .post('/push/test')
      .send({
        endpoint: 'https://fcm.googleapis.com/fcm/send/phone-ada@example.com',
        timeZone: 'Asia/Kolkata',
      })
      .expect(204);
    expect(sent[0]!.message.url).toBe(bookmark.url);
    expect(await harness.db.$count(reminders)).toBe(0);
  });
});
