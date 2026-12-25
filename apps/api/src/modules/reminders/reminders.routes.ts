import {
  DEFAULT_REMINDER_SLOTS,
  reminderActionRequestSchema,
  type ReminderSettings,
  reminderSettingsSchema,
  timeZoneSchema,
} from '@bc/shared';
import { Router } from 'express';
import type { AppContext } from '../../context';
import { HttpError } from '../../lib/http-error';
import { parseIdParam } from '../../lib/params';
import { safeEqual, sha256Hex } from '../../lib/tokens';
import { getAuthUser, requireAuth } from '../../middleware/require-auth';

export function createRemindersRouter(ctx: AppContext): Router {
  const router = Router();
  const service = () => {
    if (!ctx.reminders) {
      throw HttpError.serviceUnavailable('Notifications are not set up on this server');
    }
    return ctx.reminders;
  };

  /** Called by an outside scheduler every REMINDER_STEP_MINUTES, so the server may sleep. */
  router.post('/run', async (req, res) => {
    const secret = ctx.env.REMINDERS_CRON_SECRET;
    const given = /^bearer (.+)$/i.exec(req.get('authorization') ?? '')?.[1];
    if (!secret || !given || !safeEqual(sha256Hex(given), sha256Hex(secret))) {
      throw HttpError.unauthorized();
    }
    const result = await service().runDue();
    req.log.info(result, 'Reminders run');
    res.json(result);
  });

  router.use(requireAuth(ctx, { methods: ['session'] }));

  /** `timeZone` (the browser's) is used until the user has saved settings. */
  router.get('/settings', async (req, res) => {
    const timeZone = timeZoneSchema.catch('UTC').parse(req.query.timeZone);
    const settings: ReminderSettings = (await service().getSettings(getAuthUser(req).id)) ?? {
      timeZone,
      slots: DEFAULT_REMINDER_SLOTS,
    };
    res.json(settings);
  });

  router.put('/settings', async (req, res) => {
    const settings = reminderSettingsSchema.parse(req.body);
    await service().saveSettings(getAuthUser(req).id, settings);
    res.json(settings);
  });

  router.post('/:id/action', async (req, res) => {
    const id = parseIdParam(req.params.id, 'Reminder');
    const { action } = reminderActionRequestSchema.parse(req.body);
    if (!(await service().act(getAuthUser(req).id, id, action))) {
      throw HttpError.notFound('Reminder not found');
    }
    res.status(204).end();
  });

  return router;
}
