import { describe, expect, it } from 'vitest';
import {
  DEFAULT_REMINDER_SLOTS,
  reminderSettingsSchema,
  reminderTimeOptions,
  timeZoneSchema,
} from './reminders';

describe('reminder settings', () => {
  it('offers half-hour steps within the slot', () => {
    const options = reminderTimeOptions('afternoon');
    expect(options[0]).toBe('12:00');
    expect(options).toContain('13:30');
    expect(options.at(-1)).toBe('16:30');
  });

  it('accepts the defaults', () => {
    const settings = { timeZone: 'Asia/Kolkata', slots: DEFAULT_REMINDER_SLOTS };
    expect(reminderSettingsSchema.parse(settings)).toEqual(settings);
  });

  it('refuses times outside the slot or between steps', () => {
    for (const time of ['09:10', '23:00', '9:00']) {
      const slots = { ...DEFAULT_REMINDER_SLOTS, morning: { enabled: true, time, weekends: true } };
      expect(reminderSettingsSchema.safeParse({ timeZone: 'UTC', slots }).success).toBe(false);
    }
  });

  it('accepts only real, named time zones', () => {
    expect(timeZoneSchema.safeParse('Asia/Kolkata').success).toBe(true);
    expect(timeZoneSchema.safeParse('Mars/Base').success).toBe(false);
    expect(timeZoneSchema.safeParse('+05:30').success).toBe(false);
  });
});
