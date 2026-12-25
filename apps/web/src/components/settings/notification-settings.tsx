'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { buttonGhost, buttonPrimary, buttonSecondary, hint, panel } from '@/components/ui/styles';
import { ReminderTimes } from './reminder-times';
import { getPushState, type PushState, sendTestPush, turnOffPush, turnOnPush } from '@/lib/push';

const queryKey = ['push-state'];

const MESSAGES: Record<PushState['kind'], string> = {
  on: 'On for this device.',
  off: 'Off for this device.',
  blocked:
    'Blocked for this site. Allow notifications in your browser’s site settings, then reload.',
  insecure: 'Notifications need a secure (https) address.',
  unsupported: 'This browser can’t show notifications.',
  unavailable: 'Notifications aren’t set up on this server yet.',
};

/** Turns push notifications on or off in this browser, and sends a test one. */
export function NotificationSettings() {
  const queryClient = useQueryClient();
  const state = useQuery({ queryKey, queryFn: getPushState });
  const save = (next: PushState) => queryClient.setQueryData(queryKey, next);
  const turnOn = useMutation({ mutationFn: turnOnPush, onSuccess: save });
  const turnOff = useMutation({ mutationFn: turnOffPush, onSuccess: save });
  const test = useMutation({
    mutationFn: sendTestPush,
    onError: () => queryClient.invalidateQueries({ queryKey }),
  });

  if (state.isPending) return <p className={hint}>Loading…</p>;
  if (state.isError) {
    return <p className="text-sm text-danger">Couldn&apos;t check notifications.</p>;
  }

  const busy = turnOn.isPending || turnOff.isPending || test.isPending;
  const error = turnOn.error ?? turnOff.error ?? test.error;
  const current = state.data;

  return (
    <div className={`${panel} divide-y divide-rule`}>
      <div className="flex flex-wrap items-center gap-4 p-5">
        <span className="grid size-11 place-items-center rounded-xl bg-sunken text-ink-soft">
          <Bell size={20} aria-hidden />
        </span>
        <div className="min-w-[12rem] flex-1" aria-live="polite">
          <p className="font-semibold">Reminders on this device</p>
          <p className={`${hint} mt-0.5 max-w-prose`}>
            {test.isSuccess && current.kind === 'on' ? 'Test sent.' : MESSAGES[current.kind]}
          </p>
          {error && <p className="mt-1 text-sm text-danger">{error.message}</p>}
        </div>
        {current.kind === 'off' && (
          <button
            type="button"
            className={buttonPrimary}
            disabled={busy}
            onClick={() => turnOn.mutate()}
          >
            {turnOn.isPending ? 'Turning on…' : 'Turn on'}
          </button>
        )}
        {current.kind === 'on' && (
          <span className="flex items-center gap-2">
            <button
              type="button"
              className={buttonSecondary}
              disabled={busy}
              onClick={() => test.mutate(current.endpoint)}
            >
              {test.isPending ? 'Sending…' : 'Send a test'}
            </button>
            <button
              type="button"
              className={buttonGhost}
              disabled={busy}
              onClick={() => turnOff.mutate()}
            >
              Turn off
            </button>
          </span>
        )}
      </div>
      {current.kind === 'on' && <ReminderTimes />}
    </div>
  );
}
