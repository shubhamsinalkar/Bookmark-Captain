import { DEFAULT_REMINDER_SLOTS as slots } from '@bc/shared';
import { describe, expect, it } from 'vitest';
import { dueSlot, localTime } from './reminder-clock';

/** 25 Dec 2026 is a Friday. */
const inIndia = (time: string) => localTime(new Date(`${time}+05:30`), 'Asia/Kolkata');

describe('localTime', () => {
  it('uses the date and time where the user is', () => {
    const now = new Date('2026-12-25T20:00:00Z');
    expect(localTime(now, 'Asia/Kolkata')).toEqual({
      date: '2026-12-26',
      minutes: 90,
      isWeekend: true,
    });
    expect(localTime(now, 'America/New_York')).toEqual({
      date: '2026-12-25',
      minutes: 15 * 60,
      isWeekend: false,
    });
  });

  it('follows daylight saving', () => {
    expect(localTime(new Date('2026-07-01T08:00:00Z'), 'Europe/London').minutes).toBe(9 * 60);
    expect(localTime(new Date('2026-12-01T09:00:00Z'), 'Europe/London').minutes).toBe(9 * 60);
  });
});

describe('dueSlot', () => {
  it.each([
    ['2026-12-25T08:59', null],
    ['2026-12-25T09:00', 'morning'],
    ['2026-12-25T10:29', 'morning'],
    ['2026-12-25T10:30', null],
    ['2026-12-25T13:30', 'afternoon'],
    ['2026-12-25T19:45', 'evening'],
  ])('on a weekday at %s: %s', (time, slot) => {
    expect(dueSlot(slots, inIndia(time))).toBe(slot);
  });

  it('sends only the lunch reminder at weekends by default', () => {
    expect(dueSlot(slots, inIndia('2026-12-26T09:00'))).toBeNull();
    expect(dueSlot(slots, inIndia('2026-12-26T13:30'))).toBe('afternoon');
  });

  it('skips a slot that is switched off', () => {
    const off = { ...slots, morning: { ...slots.morning, enabled: false } };
    expect(dueSlot(off, inIndia('2026-12-25T09:00'))).toBeNull();
  });
});
