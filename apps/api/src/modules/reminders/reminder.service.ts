import { bookmarks, type Database, pushSubscriptions, reminders, reminderSettings } from '@bc/db';
import type { ReminderAction, ReminderSettings } from '@bc/shared';
import { and, desc, eq, exists, isNull, sql } from 'drizzle-orm';
import type { Logger } from 'pino';
import type { BookmarkService } from '../bookmarks/bookmark.service';
import type { PushService } from '../push/push.service';
import { dueSlot, localTime, slotAt } from './reminder-clock';
import { reminderMessage } from './reminder-message';
import { pickBookmark } from './reminder-picker';

/** After this many days of ignored reminders in a row, send one a day until one is used. */
const IGNORED_DAYS_LIMIT = 3;
/** How long a phone that is offline (a train tunnel) can still receive it. */
const TTL_SECONDS = 2 * 60 * 60;

export interface ReminderRunResult {
  sent: number;
  failed: number;
}

export function createReminderService(
  db: Database,
  push: PushService,
  bookmarkService: BookmarkService,
  logger: Logger,
  apiUrl: string,
) {
  /** Days in a row, most recent first, on which every reminder was ignored. */
  async function ignoredDays(userId: string, today: string): Promise<number> {
    const days = await db
      .select({
        // Doing anything with the bookmark counts, wherever it was done.
        used: sql<boolean>`bool_or(
          ${reminders.actedAt} is not null
          or ${bookmarks.status} <> 'unread'
          or coalesce(${bookmarks.snoozeUntil} > ${reminders.sentAt}, false)
        )`,
      })
      .from(reminders)
      .innerJoin(bookmarks, eq(bookmarks.id, reminders.bookmarkId))
      .where(and(eq(reminders.userId, userId), sql`${reminders.localDate} < ${today}`))
      .groupBy(reminders.localDate)
      .orderBy(desc(reminders.localDate))
      .limit(IGNORED_DAYS_LIMIT);
    const firstUsed = days.findIndex((day) => day.used);
    return firstUsed === -1 ? days.length : firstUsed;
  }

  async function remind(
    userId: string,
    settings: ReminderSettings,
    now: Date,
  ): Promise<'sent' | 'failed' | 'skipped'> {
    const local = localTime(now, settings.timeZone);
    const slot = dueSlot(settings.slots, local);
    if (!slot) return 'skipped';

    const today = await db
      .select({ slot: reminders.slot })
      .from(reminders)
      .where(and(eq(reminders.userId, userId), eq(reminders.localDate, local.date)));
    if (today.some((sent) => sent.slot === slot)) return 'skipped';
    if (today.length > 0 && (await ignoredDays(userId, local.date)) >= IGNORED_DAYS_LIMIT) {
      return 'skipped';
    }

    const pick = await pickBookmark(db, userId, slot, now);
    if (!pick) return 'skipped';

    // Claim the slot before sending. If two runs overlap, only one insert succeeds.
    const [reminder] = await db
      .insert(reminders)
      .values({
        userId,
        bookmarkId: pick.bookmark.id,
        slot,
        localDate: local.date,
        reason: pick.reason,
        sentAt: now,
      })
      .onConflictDoNothing()
      .returning({ id: reminders.id });
    if (!reminder) return 'skipped';

    const delivered = await push.sendToUser(
      userId,
      {
        ...reminderMessage(pick, slot, now),
        tag: 'reminder',
        actionUrl: new URL(`/reminders/${reminder.id}/action`, apiUrl).toString(),
      },
      // Commuting: the phone. At lunch, whichever is at hand.
      { ttlSeconds: TTL_SECONDS, prefer: slot === 'afternoon' ? null : 'phone' },
    );
    if (delivered > 0) return 'sent';

    // Nothing arrived, so let the next run try again.
    await db.delete(reminders).where(eq(reminders.id, reminder.id));
    return 'failed';
  }

  return {
    async getSettings(userId: string): Promise<ReminderSettings | null> {
      const [row] = await db
        .select({ timeZone: reminderSettings.timeZone, slots: reminderSettings.slots })
        .from(reminderSettings)
        .where(eq(reminderSettings.userId, userId));
      return row ?? null;
    },

    async saveSettings(userId: string, settings: ReminderSettings): Promise<void> {
      await db
        .insert(reminderSettings)
        .values({ userId, ...settings })
        .onConflictDoUpdate({ target: reminderSettings.userId, set: settings });
    },

    /** Sends every reminder that is due. Safe to call at any time, and more than once. */
    async runDue(now = new Date()): Promise<ReminderRunResult> {
      const users = await db
        .select()
        .from(reminderSettings)
        .where(
          exists(
            db
              .select({ one: sql`1` })
              .from(pushSubscriptions)
              .where(eq(pushSubscriptions.userId, reminderSettings.userId)),
          ),
        );

      const result: ReminderRunResult = { sent: 0, failed: 0 };
      for (const { userId, timeZone, slots } of users) {
        try {
          const outcome = await remind(userId, { timeZone, slots }, now);
          if (outcome !== 'skipped') result[outcome] += 1;
        } catch (error) {
          // One user's problem must not cost everyone after them their reminder.
          result.failed += 1;
          logger.error({ err: error, userId }, 'Reminder failed');
        }
      }
      return result;
    },

    /** What a reminder would look like right now. Not recorded; null with nothing to suggest. */
    async preview(userId: string, timeZone: string, now = new Date()) {
      const slot = slotAt(localTime(now, timeZone));
      const pick = await pickBookmark(db, userId, slot, now);
      return pick && reminderMessage(pick, slot, now);
    },

    /** Records what the user did with a reminder. Returns false when it isn't theirs. */
    async act(userId: string, id: string, action: ReminderAction): Promise<boolean> {
      const [row] = await db
        .select({
          bookmarkId: reminders.bookmarkId,
          status: bookmarks.status,
          // 9:00 tomorrow where the user is, like the app's own "Tomorrow morning".
          tomorrow: sql<string>`to_char(
            ((now() at time zone ${reminderSettings.timeZone})::date + 1 + time '09:00')
              at time zone ${reminderSettings.timeZone} at time zone 'UTC',
            'YYYY-MM-DD"T"HH24:MI:SS"Z"')`,
        })
        .from(reminders)
        .innerJoin(bookmarks, eq(bookmarks.id, reminders.bookmarkId))
        .innerJoin(reminderSettings, eq(reminderSettings.userId, reminders.userId))
        .where(and(eq(reminders.id, id), eq(reminders.userId, userId)));
      if (!row) return false;

      await db
        .update(reminders)
        .set({ actedAt: new Date() })
        .where(and(eq(reminders.id, id), isNull(reminders.actedAt)));
      if (action === 'tomorrow') {
        await bookmarkService.update(userId, row.bookmarkId, {
          snoozeUntil: new Date(row.tomorrow),
        });
      } else if (row.status === 'unread') {
        await bookmarkService.update(userId, row.bookmarkId, { status: 'opened' });
      }
      return true;
    },
  };
}

export type ReminderService = ReturnType<typeof createReminderService>;
