# Integrations: email summaries and Slack

The database side of both is already in place: `neon/migrations/0001_init.sql` creates the `profiles` notification and Slack columns and `notifications_log`. You only need accounts, env vars and (for email) the cron job.

Both cron routes require `Authorization: Bearer $CRON_SECRET` and return 401 when `CRON_SECRET` is unset. Vercel sends that header automatically for crons listed in `vercel.json` when `CRON_SECRET` is set in the project.

Generate a secret with:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Email summaries (Resend)

Users opt in on the board (settings → Email notifications) and choose daily or weekly. The summary lists their active To Do tasks, grouped by board, and is skipped when there are none.

1. Create a [Resend](https://resend.com) account, verify `threelanes.app` as a sending domain and create an API key.
2. Set in Vercel (and `.env.local` for local testing):
   - `RESEND_API_KEY`
   - `FROM_EMAIL` (defaults to `noreply@threelanes.app`)
   - `NEXT_PUBLIC_APP_URL` (used for links in the email)
   - `CRON_SECRET`
3. Cron: `vercel.json` calls `/api/email/send-task-summary` once a day at 17:00 UTC. The route decides per user whether a daily (24 h) or weekly (168 h) summary is due from `last_notification_sent`.
4. Test against production only on purpose, since it emails every opted-in user:

   ```powershell
   curl.exe -X POST https://www.threelanes.app/api/email/send-task-summary -H "Authorization: Bearer <CRON_SECRET>"
   ```

   `POST /api/email/preview` (signed in) returns your own summary as JSON without sending it.

## Slack (currently not shown in the UI)

The OAuth routes and the stale-card checker exist, but `components/slack-integration.tsx` isn't rendered anywhere. To turn it back on:

1. Create an app at [api.slack.com/apps](https://api.slack.com/apps) → **From scratch**.
2. **OAuth & Permissions** → Bot Token Scopes: `chat:write` (the only scope the app requests; DMs go straight to the Slack user id).
3. Redirect URLs: `https://www.threelanes.app/api/slack/callback` and, for local work, `http://localhost:3000/api/slack/callback`.
4. From **Basic Information**, set:
   - `NEXT_PUBLIC_SLACK_CLIENT_ID`
   - `SLACK_CLIENT_SECRET`
   - `NEXT_PUBLIC_SLACK_REDIRECT_URI` (the production callback above)
5. Render `<SlackIntegration />` (e.g. next to email settings).
6. Optional cron: `/api/slack/check-old-cards` DMs users about active tasks older than 6 days (at most once per 24 h per task, logged in `notifications_log`). It isn't in `vercel.json`; add it there to schedule it.

Flow: `/api/slack/auth` → Slack consent → `/api/slack/callback` (checks the signed-in user matches the OAuth `state`) → tokens saved on `profiles`. `POST /api/slack/disconnect` clears them.
