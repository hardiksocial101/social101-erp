export type ChatChannel = {
  id: string;
  kind: "PUBLIC" | "PRIVATE" | "DIRECT";
  name: string;
  unread: number;
  online: boolean; // direct messages only
};

export type ChatFileView = { id: string; name: string; mimeType: string; size: number };

export type ChatReactionView = { emoji: string; employeeIds: string[]; names: string[] };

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
};

export type ChatPerson = { id: string; name: string };

export type ChatFeed = { messages: ChatMessageView[]; typing: string[]; online: string[] };

export const MAX_MESSAGE_LENGTH = 4000;
export const MAX_CHAT_FILE_BYTES = 4 * 1024 * 1024;
export const REACTIONS = ["👍", "❤️", "😂", "🎉", "👀", "✅", "🙏", "🔥"] as const;
