# Build → launch → measure → learn

## What's new
- **Animated tutorial after sign-in.** Eight steps with an animated scene each, also shown to existing accounts. Replay it from Settings.
- **Drafts page.** Preview what Fezy made and send it back to chat to edit.
- **Ask for your numbers.** "how many signups?" in the chat returns signups, page views, link clicks and top sources. No AI call, so it doesn't use the daily limits.
- **Tracking on Fezy-built sites.** Views, link clicks and signups. No cookies, no stored IPs.
- **Which post worked.** Tagged share links (`?ref=reel`) trace visits and signups to a post.
- **Weekly check-in.** Opt-in, by email or browser notification, with one suggested next step.
- **Brand memory.** Product, one-liner, audience and tone are used in new content.
- **Landing page.** Your original design is kept. Added a build-launch-measure-learn strip, an animated "ask for your numbers" section with a phone, and an animated check-in and brand-memory section. Fixed the livestream overclaim and updated the privacy page.

## To turn it on
1. Run `apps/web/supabase/migrations/20261224120000_add_growth_loop.sql` on Supabase.
2. Set `NEXT_PUBLIC_APP_URL` to the public https address (tracking is off without it).
3. Set `CRON_SECRET`; email needs Resend and notifications need the existing push keys.
4. Redeploy. Sites published earlier start counting after you publish a change to them.

## Not tested yet
Nothing has run against a real Supabase, Vercel, GitHub, Groq or email account.

## LinkedIn posting (approve first, then post)

Fezy never posts on its own. The **Post it** button on a carousel (in chat and in Drafts) opens a preview with an editable caption; only the **Approve** button sends the request, and `/api/post` rejects anything without `approved: true`. You can post now or schedule.

Setup:
1. Run `apps/web/supabase/migrations/20261225120000_add_linkedin_posting.sql`.
2. Create a LinkedIn app, add the "Share on LinkedIn" and "Sign In with LinkedIn using OpenID Connect" products, and add the redirect URL `<NEXT_PUBLIC_APP_URL>/api/auth/linkedin/callback`.
3. Set `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET` (and optionally `LINKEDIN_API_VERSION`, default `202606`), plus `CRON_SECRET`. Redeploy.
4. Settings → LinkedIn → Connect.

Notes: carousels post as multi-image posts; reels and videos are not supported yet. Self-serve LinkedIn tokens last about 60 days with no refresh, so Settings shows "Reconnect" after that. Scheduled posts are sent by `/api/cron/post`, set to once a day in `vercel.json`; change the schedule to hourly on a Vercel plan that allows it. Instagram would need a business account and Meta app review. Not tested against a real LinkedIn account.
