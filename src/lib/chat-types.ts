export type ChatChannel = {
  id: string;
  kind: "PUBLIC" | "PRIVATE" | "DIRECT";
  name: string;
  unread: number;
  online: boolean; // direct messages only
};

export type ChatFileView = { id: string; name: string; mimeType: string; size: number };

export type ChatReactionView = { emoji: string; employeeIds: string[]; names: string[] };

export type ChatPollView = {
  question: string;
  multiple: boolean;
  closed: boolean;
  options: { text: string; voters: string[]; voterIds: string[] }[];
};

export type ChatMessageView = {
  id: string;
  parentId: string | null;
  authorId: string;
  authorName: string;
  body: string; // empty once deleted
  deleted: boolean;
  edited: boolean;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
  files: ChatFileView[];
  reactions: ChatReactionView[];
  poll: ChatPollView | null;
};

export type ChatPerson = { id: string; name: string };

export type ChatFeed = { messages: ChatMessageView[]; typing: string[]; online: string[] };

export const MAX_MESSAGE_LENGTH = 4000;
export const MAX_CHAT_FILE_BYTES = 4 * 1024 * 1024;
export const REACTIONS = ["👍", "❤️", "😂", "🎉", "👀", "✅", "🙏", "🔥"] as const;

/** Built-in stickers. A sticker message is stored as "[sticker:id]". */
export const STICKERS: Record<string, { art: string; caption: string }> = {
  nailed: { art: "🎯", caption: "Nailed it" },
  fire: { art: "🔥", caption: "On fire" },
  thanks: { art: "🙌", caption: "Thank you" },
  party: { art: "🥳", caption: "Let's celebrate" },
  chai: { art: "☕", caption: "Chai break?" },
  deadline: { art: "⏳", caption: "Deadline mode" },
  approved: { art: "✅", caption: "Client approved" },
  idea: { art: "💡", caption: "Big idea" },
  shoot: { art: "🎬", caption: "Lights, camera" },
  rocket: { art: "🚀", caption: "Ship it" },
  love: { art: "🧡", caption: "Love this" },
  help: { art: "🆘", caption: "Need a hand" },
};

export const stickerOf = (body: string) => STICKERS[body.match(/^\[sticker:(\w+)\]$/)?.[1] ?? ""] ?? null;
