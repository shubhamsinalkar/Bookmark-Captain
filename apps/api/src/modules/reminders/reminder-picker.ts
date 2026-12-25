import { type BookmarkRow, bookmarks, type Database, reminders } from '@bc/db';
import type { ReminderSlot } from '@bc/shared';
import { and, desc, eq, gt, gte, isNull, lte, ne, not, or, type SQL, sql } from 'drizzle-orm';
import { viewCondition } from '../bookmarks/bookmark.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const daysBefore = (now: Date, days: number) => new Date(now.getTime() - days * DAY_MS);

/** Don't suggest the same bookmark again sooner than this. */
const REPEAT_AFTER_DAYS = 14;
/** News ("ephemeral") is worth a nudge for this long, and pointless afterwards. */
const FRESH_DAYS = 4;
/** Snoozes that ended longer ago than this are treated like any other bookmark. */
const ENDED_SNOOZE_DAYS = 7;

export type ReminderReason = 'snooze' | 'fresh' | 'random';
export interface ReminderPick {
  bookmark: BookmarkRow;
  reason: ReminderReason;
}

/** What suits each moment. Bookmarks the AI hasn't read yet have no type or length. */
const SLOT_FIT: Record<ReminderSlot, SQL> = {
  // Something to read on the way to work.
  morning: sql`${bookmarks.contentType} <> 'video' and ${bookmarks.readMinutes} between 5 and 15`,
  // A quick one over lunch.
  afternoon: sql`${bookmarks.readMinutes} < 5`,
  // Something to watch, learn from or sink into on the way home.
  evening: sql`(${bookmarks.contentType} in ('video', 'tutorial') or ${bookmarks.readMinutes} >= 10)`,
};

/** Chooses the bookmark most worth a reminder in this slot, or null when there is none. */
export async function pickBookmark(
  db: Database,
  userId: string,
  slot: ReminderSlot,
  now: Date,
): Promise<ReminderPick | null> {
  const mine = and(eq(bookmarks.userId, userId), viewCondition('inbox', now));
  const remindedSince = (since: SQL | Date) =>
    sql`exists (select 1 from ${reminders} where ${and(
      eq(reminders.bookmarkId, bookmarks.id),
      gte(reminders.sentAt, since),
    )})`;

  // 1. A snooze that has ended: the user asked to see it again.
  const [snoozed] = await db
    .select()
    .from(bookmarks)
    .where(
      and(
        mine,
        lte(bookmarks.snoozeUntil, now),
        gt(bookmarks.snoozeUntil, daysBefore(now, ENDED_SNOOZE_DAYS)),
        not(remindedSince(sql`${bookmarks.snoozeUntil}`)),
      ),
    )
    .orderBy(desc(bookmarks.snoozeUntil))
    .limit(1);
  if (snoozed) return { bookmark: snoozed, reason: 'snooze' };

  const suggestible = and(
    mine,
    eq(bookmarks.status, 'unread'),
    not(remindedSince(daysBefore(now, REPEAT_AFTER_DAYS))),
  );

  // 2. News that is about to go stale, oldest first.
  const [fresh] = await db
    .select()
    .from(bookmarks)
    .where(
      and(
        suggestible,
        eq(bookmarks.shelfLife, 'ephemeral'),
        gte(bookmarks.savedAt, daysBefore(now, FRESH_DAYS)),
      ),
    )
    .orderBy(bookmarks.savedAt)
    .limit(1);
  if (fresh) return { bookmark: fresh, reason: 'fresh' };

  // 3. A random one that suits the moment, or else any. Older saves are likelier: weighted
  // sampling, where the smallest -ln(random)/weight wins and weight grows up to two months.
  const ageDays = sql`extract(epoch from (${now.toISOString()}::timestamptz - ${bookmarks.savedAt})) / 86400`;
  const weight = sql`(1 + least(greatest(${ageDays}, 0), 60) / 10)`;
  const [random] = await db
    .select()
    .from(bookmarks)
    .where(and(suggestible, or(isNull(bookmarks.shelfLife), ne(bookmarks.shelfLife, 'ephemeral'))))
    .orderBy(
      sql`coalesce(${SLOT_FIT[slot]}, false) desc`,
      // 1 - random() is never zero, which ln() would reject.
      sql`-ln(1 - random()) / ${weight}`,
    )
    .limit(1);
  return random ? { bookmark: random, reason: 'random' } : null;
}
