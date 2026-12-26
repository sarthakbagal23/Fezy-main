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
