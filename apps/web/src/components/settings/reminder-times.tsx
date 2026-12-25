'use client';

import {
  REMINDER_SLOTS,
  type ReminderSettings,
  type ReminderSlot,
  reminderTimeOptions,
} from '@bc/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { hint, input } from '@/components/ui/styles';
import { browserTimeZone, getReminderSettings, saveReminderSettings } from '@/lib/push';

const queryKey = ['reminder-settings'];

const SLOTS: Record<ReminderSlot, { label: string; description: string }> = {
  morning: { label: 'Morning', description: 'A 5–15 minute read' },
  afternoon: { label: 'Afternoon', description: 'Something under 5 minutes' },
  evening: { label: 'Evening', description: 'A video, tutorial or longer read' },
};

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const formatTime = (time: string) => timeFormat.format(new Date(`2026-01-01T${time}`));

/** When reminders arrive. Every change is saved at once, for all of the user's devices. */
export function ReminderTimes() {
  const queryClient = useQueryClient();
  const settings = useQuery({ queryKey, queryFn: getReminderSettings });
  const save = useMutation({
    mutationFn: saveReminderSettings,
    // One at a time, so quick changes can't be saved in the wrong order.
    scope: { id: 'reminder-settings' },
    onMutate: (next) => queryClient.setQueryData(queryKey, next),
    onError: () => queryClient.invalidateQueries({ queryKey }),
  });

  if (settings.isPending) return <p className={hint}>Loading…</p>;
  if (settings.isError) {
    return <p className="text-sm text-danger">Couldn&apos;t load reminder times.</p>;
  }

  const { slots } = settings.data;
  const change = (slot: ReminderSlot, patch: Partial<ReminderSettings['slots'][ReminderSlot]>) =>
    save.mutate({
      timeZone: browserTimeZone(),
      slots: { ...slots, [slot]: { ...slots[slot], ...patch } },
    });

  return (
    <div>
      <ul className="divide-y divide-rule">
        {REMINDER_SLOTS.map((slot) => {
          const { enabled, time, weekends } = slots[slot];
          const { label, description } = SLOTS[slot];
          return (
            <li key={slot} className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-4">
              <label className="flex min-w-[12rem] flex-1 items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-1 size-4 accent-accent"
                  checked={enabled}
                  onChange={(event) => change(slot, { enabled: event.target.checked })}
                />
                <span>
                  <span className="block text-sm font-semibold">{label}</span>
                  <span className={hint}>{description}</span>
                </span>
              </label>
              <label className="flex items-center gap-2 text-sm text-ink-soft">
                <input
                  type="checkbox"
                  className="size-4 accent-accent"
                  checked={weekends}
                  disabled={!enabled}
                  aria-label={`${label}: weekends too`}
                  onChange={(event) => change(slot, { weekends: event.target.checked })}
                />
                Weekends too
              </label>
              <div className="w-32">
                <select
                  className={input}
                  value={time}
                  disabled={!enabled}
                  aria-label={`${label} time`}
                  onChange={(event) => change(slot, { time: event.target.value })}
                >
                  {reminderTimeOptions(slot).map((option) => (
                    <option key={option} value={option}>
                      {formatTime(option)}
                    </option>
                  ))}
                </select>
              </div>
            </li>
          );
        })}
      </ul>
      <p className={`${hint} border-t border-rule px-5 py-3`} aria-live="polite">
        {save.isError ? (
          <span className="text-danger">Couldn&apos;t save. {save.error.message}</span>
        ) : (
          `Times are in ${settings.data.timeZone.replaceAll('_', ' ')}.`
        )}
      </p>
    </div>
  );
}
