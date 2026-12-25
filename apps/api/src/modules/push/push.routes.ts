import {
  type PushConfig,
  pushEndpointRequestSchema,
  pushSubscriptionInputSchema,
  pushTestRequestSchema,
} from '@bc/shared';
import { Router } from 'express';
import type { AppContext } from '../../context';
import { HttpError } from '../../lib/http-error';
import { createRateLimiter } from '../../middleware/rate-limit';
import { getAuthUser, requireAuth } from '../../middleware/require-auth';

const TEST_TTL_SECONDS = 60;

export function createPushRouter(ctx: AppContext): Router {
  const router = Router();
  const push = () => {
    if (!ctx.push)
      throw HttpError.serviceUnavailable('Notifications are not set up on this server');
    return ctx.push;
  };

  router.use(requireAuth(ctx, { methods: ['session'] }));

  router.get('/config', (_req, res) => {
    res.json({ publicKey: ctx.push?.publicKey ?? null } satisfies PushConfig);
  });

  router.post('/subscriptions', async (req, res) => {
    const input = pushSubscriptionInputSchema.parse(req.body);
    await push().subscribe(getAuthUser(req).id, input);
    res.status(204).end();
  });

  // POST rather than DELETE: the endpoint is a long, secret-like URL that belongs in a body.
  router.post('/subscriptions/remove', async (req, res) => {
    const { endpoint } = pushEndpointRequestSchema.parse(req.body);
    await push().unsubscribe(getAuthUser(req).id, endpoint);
    res.status(204).end();
  });

  // A sample of a real reminder, so the test shows what to expect.
  router.post('/test', createRateLimiter({ windowMs: 60_000, limit: 5 }), async (req, res) => {
    const { endpoint, timeZone } = pushTestRequestSchema.parse(req.body);
    const sample = await ctx.reminders?.preview(getAuthUser(req).id, timeZone);
    const result = await push().sendToDevice(
      getAuthUser(req).id,
      endpoint,
      {
        ...(sample ?? {
          title: 'Notifications are working',
          body: 'Save some bookmarks, and reminders about them will look like this.',
          url: '/inbox',
        }),
        tag: 'test',
      },
      { ttlSeconds: TEST_TTL_SECONDS },
    );
    if (!result || result.status === 'gone') {
      throw HttpError.notFound('This device is no longer subscribed. Turn notifications on again.');
    }
    if (result.status === 'failed') {
      req.log.warn({ err: result.error }, 'Test notification failed');
      throw HttpError.serviceUnavailable('The push service refused the notification. Try again.');
    }
    res.status(204).end();
  });

  return router;
}
