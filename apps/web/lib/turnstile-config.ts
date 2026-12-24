export function isTurnstileEnabled(): boolean {
  const configured = process.env.NEXT_PUBLIC_TURNSTILE_ENABLED?.toLowerCase();
  if (configured === "false") return false;
  if (configured === "true") return true;

  return (
    process.env.NODE_ENV === "production" ||
    Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY)
  );
}
