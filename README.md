# Muse

## CAPTCHA protection

Muse's auth pages use Cloudflare Turnstile independently of Supabase's CAPTCHA
setting. To disable the widget and Muse's server-side token verification, set
`NEXT_PUBLIC_TURNSTILE_ENABLED=false` in `apps/web/.env.local` and in the
production deployment environment, then restart local development and redeploy
production. Also turn off CAPTCHA in Supabase Auth if it is enabled there.
Without an explicit setting, protection remains enabled in production and is
enabled locally when a Turnstile site key is configured.
