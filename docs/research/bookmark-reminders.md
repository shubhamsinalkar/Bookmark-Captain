# Bookmark reminders: research

Researched 2026-12-25 from official docs, specs and source. **[Inference]** marks my own reasoning; **[Unverified]** marks things no primary source confirmed. Prices and limits change, so recheck before building.

## Summary and recommendation

**Send at most one useful reminder a day, chosen by the server, delivered first by the Chrome extension.** Add a phone channel second.

1. **Two kinds of reminder.** _Promised_: a snooze the user set has ended. _Suggested_: one save the app picks when the user hasn't been back. Today a snooze ends silently.
2. **Phase 1: extension notification.** An alarm fires at the user's chosen time, the extension asks the API "anything to show?", and shows the answer. The browser is the clock, so the server needs no scheduler. It works even if Render has spun down, provided slow starts are retried. Limit: a computer with Chrome running.
3. **Phase 2: reach the phone.** Web Push if the user will accept a one-time setup (on iPhone, adding the app to the Home Screen); email if a weekly digest suits them better and they own a domain. Both need a server-side trigger: an external cron calling one endpoint, or an in-process timer if Render is on a paid instance.
4. **The database decides, not the channel.** Every channel claims a reminder through one table with a unique key, so two browsers or a retry can't normally show it twice.

**Biggest unknown: is the Render API on a free or paid instance?** The repo doesn't say, and it decides the phase 2 scheduler.

## Delivery channels

| Channel                    | Reaches the user when                                                                                          | Setup for the user                                         | Cost                         | Main catch                                  |
| -------------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ---------------------------- | ------------------------------------------- |
| **Extension notification** | Chrome is running on a computer                                                                                | Approve one new permission                                 | Free                         | No phone                                    |
| **Web Push**               | Android: browser closed is fine. Desktop: browser must usually be running. iPhone: only from a Home Screen app | Click "Turn on", per browser                               | Free, no push account needed | Needs a service worker and a server trigger |
| **Email digest**           | Any device                                                                                                     | None (address known, but password sign-ups are unverified) | Free at this scale           | Needs a domain you own                      |
| **Telegram bot**           | Any device with Telegram                                                                                       | Open a link, press Start                                   | Free                         | Only for Telegram users                     |
| **Calendar feed**          | Any calendar app                                                                                               | Paste a URL                                                | Free                         | Refresh timing is out of your control       |

### Chrome extension

- `chrome.notifications` needs the `notifications` permission, which shows the warning "Display notifications" ([permissions list](https://developer.chrome.com/docs/extensions/reference/permissions-list)). Notifications support up to two buttons, and `requireInteraction` keeps one on screen ([API](https://developer.chrome.com/docs/extensions/reference/api/notifications)).
- Adding it as a required permission **disables existing installs until the user approves** ([Push in extensions](https://developer.chrome.com/docs/extensions/how-to/integrate/web-push)). Chrome suggests optional permissions requested at runtime instead ([permission warnings](https://developer.chrome.com/docs/extensions/develop/concepts/permission-warnings)), and `notifications` is not on the list of permissions that can't be optional ([permissions API](https://developer.chrome.com/docs/extensions/reference/api/permissions)). Use `optional_permissions` with a "Turn on reminders" button.
- **Sleep:** alarms don't wake the computer; missed ones fire once on wake ([alarms](https://developer.chrome.com/docs/extensions/reference/api/alarms)). This has applied since Chrome 123 ([what's new](https://developer.chrome.com/docs/extensions/whats-new)); the manifest allows 116.
- **Restarts:** alarms persist by default, but Chrome advises checking they exist whenever the service worker starts ([alarms](https://developer.chrome.com/docs/extensions/reference/api/alarms)). **[Unverified]** whether an alarm missed while Chrome was fully closed fires at next start; recompute on `onStartup` instead.
- **Limits:** Chrome's pages disagree on the shortest interval: one second in the [alarms reference](https://developer.chrome.com/docs/extensions/reference/api/alarms), 30 seconds in [what's new](https://developer.chrome.com/docs/extensions/whats-new). Neither matters for a daily alarm. **[Unverified]** a 500-alarm cap; one alarm is enough anyway.
- **Server push to the extension:** the standard Push API works with the same `notifications` permission and no extra prompt, and can be silent from Chrome 121 ([guide](https://developer.chrome.com/docs/extensions/how-to/integrate/web-push)). The older [`chrome.gcm`](https://developer.chrome.com/docs/extensions/reference/api/gcm) needs its own permission, so prefer Push if server push is ever needed.

### Web Push

- **How it works:** a service worker receives the message; the server signs requests with a VAPID key, with no Google project needed ([web.dev FAQ](https://web.dev/articles/push-notifications-faq)). Next.js documents the full path with `app/manifest.ts`, `public/sw.js` and the `web-push` package ([Next.js guide](https://nextjs.org/docs/app/guides/progressive-web-apps)).
- **Support:** `subscribe()` has worked across browsers since March 2023. Chrome and Edge reject it unless `userVisibleOnly: true` ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/PushManager/subscribe)).
- **iPhone/iPad:** iOS 16.4+, only for a web app added to the Home Screen (manifest `display` of `standalone` or `fullscreen`), and only after a tap ([WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)).
- **Permission prompt:** request it from a click. Firefox has enforced this since version 72 ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/PushManager/subscribe)), and Safari requires it ([WebKit](https://webkit.org/blog/12945/meet-web-push/)).
- **Browser closed:**
  - Android wakes the browser. On Windows and Mac, Chrome must be running, though it may have no window open ([web.dev FAQ](https://web.dev/articles/push-notifications-faq)).
  - Safari on Mac needn't be running ([WebKit](https://webkit.org/blog/12945/meet-web-push/)).
  - Firefox is rolling out closed-browser delivery to some Windows users ([Mozilla](https://support.mozilla.org/en-US/kb/push-notifications-firefox)).
  - **[Unverified]** Edge on Windows when fully closed.
- **Late delivery:** each message must carry a TTL, after which the push service drops it ([RFC 8030](https://www.rfc-editor.org/rfc/rfc8030.txt)). A few hours stops last night's reminder appearing at breakfast. A `Topic` replaces an undelivered older message; delete subscriptions that return 404 or 410 ([web.dev](https://web.dev/articles/push-notifications-web-push-protocol)).

### Email digest

| Provider     | Free tier                                                                                             | Note                                                                                               |
| ------------ | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| **Resend**   | 100 a day, 3,000 a month ([quotas](https://resend.com/docs/knowledge-base/account-quotas-and-limits)) | Idempotency keys kept 24 hours ([docs](https://resend.com/docs/dashboard/emails/idempotency-keys)) |
| **Brevo**    | 300 a day, once the account is approved ([pricing](https://www.brevo.com/pricing/))                   | More headroom                                                                                      |
| **Postmark** | 100 a month, then from $15 a month ([pricing](https://postmarkapp.com/pricing))                       | Too small beyond testing                                                                           |

- **Domain:** Resend needs a verified domain you own ([domains](https://resend.com/docs/dashboard/domains/introduction)). Without one, its test address can only email your own account address ([docs](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain)). That is enough for a one-person trial.
- **Unsubscribe:** Gmail requires one-click unsubscribe on marketing and subscribed mail only above 5,000 messages a day ([Gmail](https://support.google.com/a/answer/81126?hl=en)). Yahoo asks it of bulk senders, honoured within 2 days ([Yahoo](https://senders.yahooinc.com/best-practices/)). Add it anyway: send `List-Unsubscribe` and `List-Unsubscribe-Post`, and accept a POST that has no login cookie ([RFC 8058](https://www.rfc-editor.org/rfc/rfc8058.txt)).
- **Render:** free web services can't use SMTP ports 25, 465 or 587 ([Render](https://render.com/docs/free)), so use the provider's HTTP API.

### Telegram and calendar

- **Telegram:** free for developers, but bots can't message first ([overview](https://core.telegram.org/bots)). Link accounts with `t.me/<bot>?start=<token>`; the token holds up to 64 characters ([deep linking](https://core.telegram.org/bots/features#deep-linking)). Limits are about one message a second per chat and 30 a second overall ([FAQ](https://core.telegram.org/bots/faq)).
- **Calendar:** Google Calendar can subscribe to a URL ([help](https://support.google.com/calendar/answer/37100?hl=en)). A feed can only _suggest_ a refresh interval ([RFC 7986](https://www.rfc-editor.org/rfc/rfc7986.txt)). **[Unverified]** Google's real interval; only forum posts give figures, from hours to days. Not suitable for "remind me at 8 pm".

## Scheduling

What constrains the choice:

- **Render free:** spins down after 15 minutes without inbound traffic, takes about a minute to return, may restart at any time, and gets 750 hours a month per workspace ([docs](https://render.com/docs/free)). The cheapest paid instance is $7 a month ([pricing](https://render.com/pricing)). **[Unverified]** whether an open `/events` stream counts as traffic; the docs name only HTTP requests and WebSocket messages.
- **Neon:** suspends after 5 idle minutes, fixed on the free plan, and wakes in a few hundred milliseconds ([docs](https://neon.com/docs/introduction/scale-to-zero)). Free includes 100 CU-hours a month, about 400 hours at the smallest size ([plans](https://neon.com/docs/introduction/plans)).
- **[Inference]** At 0.25 CU, one wake-up costs about 0.02 CU-hours. Polling at least every 5 minutes keeps Neon awake all month, about 180 CU-hours and over the free allowance. One or two wake-ups a day cost about 1.

| Option                                | Works on free Render?                | Wakes Neon                  | Cost              | Missed runs                             | Verdict                         |
| ------------------------------------- | ------------------------------------ | --------------------------- | ----------------- | --------------------------------------- | ------------------------------- |
| **Extension alarm asks the API**      | Yes, with a retry for the slow start | Once per browser per day    | Free              | Fires on wake; recheck at browser start | **Phase 1**                     |
| **External cron → endpoint**          | Yes; the call wakes it               | Once per call               | Free              | Next call catches up                    | **Phase 2 on free Render**      |
| **In-process timer to next due time** | No; dies when the service spins down | Only when due               | $7/month instance | Recheck at boot                         | **Phase 2 on paid Render**      |
| **Render cron job**                   | Yes; separate service                | Once per run                | From $1/month     | Next run catches up                     | Good paid alternative           |
| **Neon Function Trigger**             | Yes; runs on Neon                    | Once per run, if it queries | Free allowance    | Neon retries for up to 72 hours         | Promising, but a second runtime |
| **pg_cron on Neon**                   | n/a                                  | Can't wake Neon             | –                 | Skipped while suspended                 | **No**                          |
| **pg-boss**                           | No; needs a live process             | Constantly                  | Neon usage        | Job queue handles it                    | **No**                          |

**Details behind the table**

- **In-process timer:** Node treats a delay over 2,147,483,647 ms (about 24.8 days) as 1 ms ([Node](https://nodejs.org/api/timers.html)), so a far-off reminder would fire at once. Cap the delay and recompute.
- **Render cron:** UTC only, one run at a time, $1 a month minimum ([docs](https://render.com/docs/cronjobs)). There is no free cron instance ([docs](https://render.com/docs/free)).
- **External cron:**
  - [cron-job.org](https://cron-job.org/en/faq/) is free, runs up to every minute and allows custom headers for a secret. It times out after 30 seconds and may disable a job after more than 25 failures in a row. **[Inference]** A free Render start of about a minute will exceed that, so schedule a warm-up call to `/healthz` a few minutes earlier.
  - GitHub Actions schedules accept a time zone, but can be delayed or dropped under load, and stop after 60 days without activity in a public repo ([docs](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)).
- **Neon:** its own docs say `pg_cron` runs only while the compute is active and point to scheduled Function Triggers instead ([pg_cron](https://neon.com/docs/extensions/pg_cron)). Those fire at scale to zero, in UTC, and can deliver twice ([triggers](https://neon.com/docs/compute/functions/triggers/overview)).
- **pg-boss:** workers poll every 2 seconds by default ([workers](https://pgboss.io/api/workers)) and maintenance runs every 60 ([constructor](https://pgboss.io/api/constructor)). **[Inference]** That would never let Neon suspend.

**Time zones and daylight saving.** Store an IANA zone such as `Asia/Kolkata` plus a local time, not a UTC offset: full names carry daylight-saving rules, abbreviations are fixed offsets ([PostgreSQL](https://www.postgresql.org/docs/current/datatype-datetime.html)). Compute each next time fresh rather than adding 24 hours. A UTC-only cron should run hourly, or at the user's converted time, and let the API decide who is due.

**Duplicate protection.** During a Render deploy the old instance keeps running for at least 60 seconds after traffic moves ([deploys](https://render.com/docs/deploys)), so even a "single" instance can briefly be two. **[Inference]** Use:

- A `reminders` row inserted before sending, with a unique key: `(bookmark_id, snooze_until)` for promised reminders, `(user_id, local_date)` for suggested ones. Only the insert that succeeds may send.
- A short lease, as in the enrichment queue, so a crash between claiming and sending is retried.
- The same id as the notification id, push `Topic` and email idempotency key. No design guarantees exactly once; these make a repeat rare and mostly invisible.

## Choosing what to remind about

**What the platforms say**

- Good notifications are "timely, relevant, and precise" ([Chrome](https://developer.chrome.com/docs/lighthouse/best-practices/notification-on-start)).
- Ask when the benefit is obvious, not on page load, and offer a settings panel to turn it off ([web.dev](https://web.dev/articles/push-notifications-permissions-ux)). A natural moment here is right after the first snooze: "Want a nudge when it's back?"
- Android: let people get familiar with the app first, then request permission in context so its purpose is clear ([Android](https://developer.android.com/develop/ui/compose/notifications/notification-permission)).
- Fewer than 1% of Chrome web notifications get any interaction. Chrome now removes permission from sites with low engagement **and** high volume; installed web apps are exempt. Its tests suggest lower-volume sites gained clicks ([Chromium](https://blog.google/chromium/automatic-notification-permission/)).
- Apple: match interruption to real urgency, and provide in-app notification settings ([HIG](https://developer.apple.com/design/human-interface-guidelines/managing-notifications)).
- Chrome puts sites with very low acceptance rates on a quieter prompt ([Chromium](https://blog.chromium.org/2020/01/introducing-quieter-permission-ui-for.html)).

None of these gives an ideal number per day. "At most one" is my judgement.

**What similar apps do**

| App                    | Approach                                                                                                                                                                                                                                                   |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Raindrop**           | User picks a date and time per bookmark; push or email; one-time only; paid feature ([help](https://help.raindrop.io/reminders))                                                                                                                           |
| **Readwise**           | Daily Review of highlights by email or app ([site](https://readwise.io/read)). Showing an item sharply lowers its chance of returning, and users can tune frequency by source ([help](https://docs.readwise.io/highlights/docs/faqs/reviewing-highlights)) |
| **Readwise Reader**    | Daily Digest with a badge that is never more than 1 ([help](https://docs.readwise.io/reader/docs/faqs/daily-digest))                                                                                                                                       |
| **Pocket**             | Shut down 8 July 2025 ([Mozilla](https://support.mozilla.org/en-US/kb/future-of-pocket)); its past reminder behaviour wasn't checked                                                                                                                       |
| **Matter, Instapaper** | **[Unverified]** no official page on reminders found                                                                                                                                                                                                       |

**Suggested rule [Inference].** Raindrop only covers promises; Readwise only covers resurfacing. This app has the data for both:

1. A snooze that has ended always wins.
2. Otherwise, only if the user hasn't opened the app today, pick one unfinished save: `ephemeral` in its first few days, then `timely` in its first weeks, then short `evergreen` items.
3. Never suggest an `ephemeral` save that is already stale. Don't repeat a save for about two weeks.
4. Back off when ignored, and stop after several in a row until the user returns.
5. Show the AI headline, reading time and a reason ("4 min read, saved 3 weeks ago"), with **Open** and **Tomorrow** buttons.

## Codebase fit

**An uncommitted prototype already exists:** `apps/extension/prototypes/reminders.prototype.html`. It simulates one reminder a day at 8 pm, quiet hours from 10 pm to 8 am, gaps of 1, 2, 4 and 7 days when ignored, a 14-day repeat gap, and funny, Hinglish or plain wording. Its rules closely match the ones above. Its data differs from the app: it uses `short-lived`, where the app has `timely` and `ephemeral`.

**What exists**

| Piece                 | Where                                                                                                              | Use for reminders                                                                                                          |
| --------------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Snooze time and index | `packages/db/src/schema.ts:109`, `:138-140`                                                                        | Finds ended snoozes. The index leads with `user_id`, so an all-users "next due" query needs another                        |
| Snooze menu           | `apps/web/src/components/inbox/bookmark-actions.tsx:23-27`; 9:00 local in `apps/web/src/lib/format.ts:77-82`       | Time is worked out in the browser; the server never learns the zone                                                        |
| Views                 | `apps/api/src/modules/bookmarks/bookmark.service.ts:101-116`, mirrored in `apps/web/src/lib/bookmark-view.ts:8-27` | A snooze ends purely by comparing with "now", so **no event fires**                                                        |
| AI fields             | `packages/db/src/schema.ts:121-127`; meanings in `apps/api/src/modules/ai/enricher.ts:73`                          | Headline, minutes and shelf life for choosing and wording. Null when AI is off, so a fallback is needed                    |
| Worker pattern        | `apps/api/src/modules/ai/enrichment.worker.ts:43-53`, `:92-97`; started in `apps/api/src/server.ts:25-40`          | Model for an in-process timer. Its `setTimeout` has no 24.8-day cap; retries are short, reminders aren't                   |
| Live events           | `apps/api/src/modules/events/events.routes.ts:68-96`; event types in `packages/shared/src/bookmarks.ts:224-226`    | Only reaches an open tab; useful for an in-app banner                                                                      |
| Extension permissions | `apps/extension/scripts/manifest.ts:44`                                                                            | Has `alarms`; lacks `notifications`                                                                                        |
| Extension alarms      | `apps/extension/src/background/index.ts:51-67`                                                                     | Alarm routing is ready to extend                                                                                           |
| Extension API client  | `apps/extension/src/background/api.ts:4`, `:21-45`                                                                 | Token auth and retryable errors. Its 30-second timeout is shorter than a free Render start, so retry a minute or two later |
| Email unsubscribe     | `apps/api/src/middleware/origin-check.ts:19-27`                                                                    | POSTs without an `Origin` header already pass                                                                              |

**What's missing**

- **Web app:** no web manifest, service worker or `public/` folder.
- **Data:** no user time zone, reminder settings, last-visit time or reminder history. `updated_at` can't stand in for a visit, because it changes on every row update (`packages/db/src/schema.ts:24-27`), including AI enrichment.
- **Deployment:** no `render.yaml`, Dockerfile or deployment guide. The only hints are `README.md:135-138` and `.env.example:27`.

**Phase 1 work**

- **Database:** `reminder_settings` (on/off, time zone, local time, tone) and `reminders` (bookmark, kind, due, claimed, shown, outcome).
- **API:** a reminders module that chooses, claims and records outcomes, plus settings routes and a last-visit stamp. Schemas go in `@bc/shared`.
- **Extension:** optional `notifications` permission, a daily alarm rechecked on startup, and top-level click and button listeners.
- **Web:** a Reminders section in Settings, and an update to `docs/USER_GUIDE.md`.

**Phase 2 adds** either `push_subscriptions`, a manifest and a service worker, or an email sender with an unsubscribe route. Both add a trigger endpoint protected by a secret, with new variables in `apps/api/src/config/env.ts`.

## Open decisions for you

1. **Where do you want to be reminded?** Computer, phone or both? If phone: Android or iPhone? _Suggestion: computer first._
2. **What counts as success?** Opening the saved item, or clearing the inbox? _Suggestion: opening it._
3. **Which reminders?** Ended snoozes, app-chosen suggestions, or both? _Suggestion: both, with snoozes first._
4. **One item or a digest?** _Suggestion: one item daily; a weekly digest only if you add email._
5. **When, and how often at most?** _Suggestion: one a day at a time you pick, 8 pm by default._
6. **If you ignore it?** _Suggestion: back off, then go silent until you return._
7. **Should a snooze count toward the daily limit?** If three end together: three notifications or one? _Suggestion: one, saying "3 saves are back"._
8. **Tone?** Funny, Hinglish or plain, and may titles show on screen? _Suggestion: your choice of tone, with a switch to hide titles._
9. **Is Render free or paid, and do you own a domain?** These decide the phase 2 scheduler and whether email is possible.
10. **Just you, or other users too?** Just you makes Telegram or a test-address email reasonable shortcuts.
