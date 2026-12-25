import { minutesOfDay, REMINDER_SLOTS, type ReminderSettings, type ReminderSlot } from '@bc/shared';

/** A reminder can still go out this long after its time, e.g. when the server was asleep. */
const GRACE_MINUTES = 90;

export interface LocalTime {
  /** "2026-12-25" */
  date: string;
  minutes: number;
  isWeekend: boolean;
}

export function localTime(now: Date, timeZone: string): LocalTime {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)!.value;
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    minutes: Number(get('hour')) * 60 + Number(get('minute')),
    isWeekend: ['Sat', 'Sun'].includes(get('weekday')),
  };
}

/** The slot to send now, if any. With several (short gaps between them), the latest wins. */
export function dueSlot(slots: ReminderSettings['slots'], local: LocalTime): ReminderSlot | null {
  return (
    REMINDER_SLOTS.filter((slot) => {
      const { enabled, time, weekends } = slots[slot];
      const late = local.minutes - minutesOfDay(time);
      return enabled && (weekends || !local.isWeekend) && late >= 0 && late < GRACE_MINUTES;
    }).at(-1) ?? null
  );
}

/** The slot whose kind of bookmark suits this time of day, whatever the user's settings. */
export function slotAt(local: LocalTime): ReminderSlot {
  if (local.minutes < 12 * 60) return 'morning';
  return local.minutes < 17 * 60 ? 'afternoon' : 'evening';
}
