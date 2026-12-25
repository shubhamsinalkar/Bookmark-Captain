import type { PushMessage, ReminderSlot } from '@bc/shared';
import type { ReminderPick } from './reminder-picker';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_TITLE_LENGTH = 120;

const SLOT_TITLES: Record<ReminderSlot, string> = {
  morning: 'Morning read',
  afternoon: 'Lunch break',
  evening: 'Evening pick',
};

function savedAgo(savedAt: Date, now: Date): string {
  const days = Math.floor((now.getTime() - savedAt.getTime()) / DAY_MS);
  if (days < 1) return 'Saved today';
  if (days < 14) return `Saved ${days} ${days === 1 ? 'day' : 'days'} ago`;
  if (days < 60) return `Saved ${Math.floor(days / 7)} weeks ago`;
  if (days < 365) return `Saved ${Math.floor(days / 30)} months ago`;
  return 'Saved over a year ago';
}

/** e.g. "Morning read · 8 min" / "How Postgres indexes work" / "Saved 3 weeks ago". */
export function reminderMessage(
  { bookmark, reason }: ReminderPick,
  slot: ReminderSlot,
  now: Date,
): Omit<PushMessage, 'tag'> {
  const name = bookmark.headline ?? bookmark.title ?? new URL(bookmark.url).hostname;
  const why = {
    snooze: 'Back from snooze',
    fresh: 'Best read in the next few days',
    random: savedAgo(bookmark.savedAt, now),
  }[reason];
  return {
    title: bookmark.readMinutes
      ? `${SLOT_TITLES[slot]} · ${bookmark.readMinutes} min`
      : SLOT_TITLES[slot],
    body: `${name.length > MAX_TITLE_LENGTH ? `${name.slice(0, MAX_TITLE_LENGTH - 1)}…` : name}\n${why}`,
    url: bookmark.url,
  };
}
