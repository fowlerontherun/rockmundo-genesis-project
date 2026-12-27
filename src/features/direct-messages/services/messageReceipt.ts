interface ExpectedMessageReceipt {
  senderProfileId: string;
  conversationId?: string;
  recipientProfileId?: string;
  body: string;
  clientMessageId: string;
  replyToMessageId: string | null;
}

/** Encode separate fields; message text cannot impersonate a reply suffix. */
export function messageRequestIdentity(kind: "canonical" | "fallback", sender: string, target: string, body: string, reply: string | null): string {
  return JSON.stringify([kind, sender, target, body, reply]);
}

/** Both current send RPCs return a direct_messages row. A transport success
 * alone is not a confirmed message. Never clear a retry key on an empty or
 * mismatched receipt, including one attributed to a different character.
 */
export function requireMessageReceipt(value: unknown, expected: ExpectedMessageReceipt): void {
  const row = value && typeof value === "object" ? value as Record<string, unknown> : null;
  if (!row || typeof row.id !== "string" || !row.id ||
      row.sender_profile_id !== expected.senderProfileId ||
      row.client_message_id !== expected.clientMessageId ||
      row.body !== expected.body ||
      (row.reply_to_message_id ?? null) !== expected.replyToMessageId ||
      (expected.conversationId !== undefined && row.conversation_id !== expected.conversationId) ||
      (expected.recipientProfileId !== undefined && row.recipient_profile_id !== expected.recipientProfileId)) {
    throw new Error("Message delivery could not be confirmed for this character. Refresh the conversation before retrying.");
  }
}
