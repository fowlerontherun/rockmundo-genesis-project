export const CHAT_COMPOSER_EMOJI = [
  ["😀", "Smile"], ["😂", "Laugh"], ["❤️", "Heart"], ["👍", "Thumbs up"],
  ["👏", "Applause"], ["🔥", "Fire"], ["🤘", "Rock on"], ["🎉", "Celebration"],
  ["🎸", "Guitar"], ["🎤", "Microphone"], ["🥁", "Drums"], ["🎹", "Keyboard"],
  ["🎵", "Music note"], ["🎧", "Headphones"], ["💿", "Record"], ["🎟️", "Ticket"],
] as const;

export function insertChatEmoji(draft: string, emoji: string, start: number, end: number, limit: number) {
  const left = Math.max(0, Math.min(draft.length, start));
  const right = Math.max(left, Math.min(draft.length, end));
  const value = draft.slice(0, left) + emoji + draft.slice(right);
  return value.length <= limit ? { value, caret: left + emoji.length } : null;
}
