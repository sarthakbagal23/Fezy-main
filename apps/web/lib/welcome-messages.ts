/**
 * Greetings shown in the centre of the Agent chat before the first message is
 * sent. One is picked at random per mount (client-side, so SSR can't mismatch).
 *
 * Edit freely — order doesn't matter and the list can be any length. Keep them
 * short; they render large in a serif face and wrap badly past ~six words.
 */
export const WELCOME_MESSAGES: string[] = [
  "What are we fixing today?",
  "Let's get cooking",
  "Ready when you are.",
  "What needs a look?",
  "Ready to create?",
  "What did you want to check?",
];

/** Random greeting. Call from an effect, never during render — see above. */
export function pickWelcomeMessage(): string {
  const index = Math.floor(Math.random() * WELCOME_MESSAGES.length);
  return WELCOME_MESSAGES[index] ?? WELCOME_MESSAGES[0]!;
}
