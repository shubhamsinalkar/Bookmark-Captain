import { z } from 'zod';

/** Times of day a reminder can be sent. Each has its own kind of bookmark (see the API's picker). */
export const REMINDER_SLOTS = ['morning', 'afternoon', 'evening'] as const;
export const reminderSlotSchema = z.enum(REMINDER_SLOTS);
export type ReminderSlot = z.infer<typeof reminderSlotSchema>;

/** The scheduler looks for due reminders this often, so times are offered in the same steps. */
export const REMINDER_STEP_MINUTES = 30;

/** Local "HH:MM" times a slot may be set to, first and last. */
export const REMINDER_TIME_RANGES: Record<ReminderSlot, readonly [first: string, last: string]> = {
  morning: ['05:00', '11:30'],
  afternoon: ['12:00', '16:30'],
  evening: ['17:00', '22:30'],
};

export function minutesOfDay(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours! * 60 + minutes!;
}

/** Every time a slot can be set to, e.g. ["05:00", "05:30", …]. */
export function reminderTimeOptions(slot: ReminderSlot): string[] {
  const [first, last] = REMINDER_TIME_RANGES[slot].map(minutesOfDay) as [number, number];
  const options: string[] = [];
  for (let m = first; m <= last; m += REMINDER_STEP_MINUTES) {
    options.push(
      `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`,
    );
  }
  return options;
}

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** An IANA name such as "Asia/Kolkata": unlike an offset, it knows about daylight saving. */
export const timeZoneSchema = z
  .string()
  .max(64)
  .regex(/^[A-Za-z]/, 'Use a time zone name, not an offset')
  .refine(isTimeZone, { message: 'Unknown time zone' });

const slotSettings = (slot: ReminderSlot) =>
  z.object({
    enabled: z.boolean(),
    time: z.enum(reminderTimeOptions(slot)),
    /** Also on Saturdays and Sundays. */
    weekends: z.boolean(),
  });

export const reminderSettingsSchema = z.object({
  timeZone: timeZoneSchema,
  slots: z.object({
    morning: slotSettings('morning'),
    afternoon: slotSettings('afternoon'),
    evening: slotSettings('evening'),
  }),
});
export type ReminderSettings = z.infer<typeof reminderSettingsSchema>;

export const DEFAULT_REMINDER_SLOTS: ReminderSettings['slots'] = {
  morning: { enabled: true, time: '09:00', weekends: false },
  afternoon: { enabled: true, time: '13:30', weekends: true },
  evening: { enabled: true, time: '19:30', weekends: false },
};

/** What the user did with a reminder: opened it, or asked to see it again tomorrow. */
export const reminderActionRequestSchema = z.object({ action: z.enum(['open', 'tomorrow']) });
export type ReminderAction = z.infer<typeof reminderActionRequestSchema>['action'];
