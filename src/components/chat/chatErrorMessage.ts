/** Map known server errors to safe, actionable player-facing messages. */
export function chatErrorMessage(error: unknown, fallback: string): string {
  const raw = typeof error === "string" ? error : error && typeof error === "object" && "message" in error ? String(error.message) : "";
  const message = raw.toLowerCase();
  if (/too many social actions|rate.limit|too many requests/.test(message)) return "You're sending actions too quickly. Wait a moment and try again.";
  if (message.includes("repeating the same message")) return "Wait five seconds before repeating the same message.";
  if (/invalid chat character|invalid reaction character|active_profile_required|active character changed/.test(message)) return "Your active character has changed. Reopen chat and try again.";
  if (/conversation_membership|conversation_not_found|conversation membership unavailable|conversation_unavailable|chat channel unavailable|row.level security|permission denied|player_unavailable|reaction unavailable/.test(message)) return "This conversation or action is no longer available to your character.";
  if (/message_too_long|500 characters/.test(message)) return "Your message is too long. Shorten it and try again.";
  if (/message_empty|message must contain/.test(message)) return "Enter a non-empty message before sending.";
  if (message.includes("reply_message_invalid")) return "That reply is no longer available. Remove the reply and try again.";
  return fallback;
}
