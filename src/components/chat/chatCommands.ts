export type ChatCommandDestination = "world" | "help" | "recruit" | "band" | "city" | "nightclub" | "festival" | "friends" | "online";
export type ChatCommandAction = ChatCommandDestination | "latest" | "commands";

export const CHAT_COMMANDS: ReadonlyArray<{ command: string; action: ChatCommandAction; description: string }> = [
  { command: "/world", action: "world", description: "Open World Chat" },
  { command: "/help", action: "help", description: "Open Help Chat" },
  { command: "/recruit", action: "recruit", description: "Open Recruitment Chat" },
  { command: "/city", action: "city", description: "Open chat in your current city" },
  { command: "/club", action: "nightclub", description: "Open your active nightclub chat" },
  { command: "/festival", action: "festival", description: "Open festival attendee chat" },
  { command: "/band", action: "band", description: "Open your Band Chat" },
  { command: "/friends", action: "friends", description: "Open friends and conversations" },
  { command: "/online", action: "online", description: "Find recently online players" },
  { command: "/latest", action: "latest", description: "Jump to the newest message" },
  { command: "/commands", action: "commands", description: "Show available chat commands" },
];

export function parseChatCommand(text: string): ChatCommandAction | null {
  // Match only complete, known commands. Shared game paths, ordinary
  // messages and commands with arguments are not silently swallowed.
  const input = text.trim().toLowerCase();
  return CHAT_COMMANDS.find(item => item.command === input)?.action ?? null;
}

export function suggestChatCommands(text: string) {
  const input = text.trimStart().toLowerCase();
  if (!/^\/[a-z]*$/.test(input)) return [];
  return CHAT_COMMANDS.filter(item => item.command.startsWith(input));
}
