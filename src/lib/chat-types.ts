export type ChatChannel = {
  id: string;
  kind: "PUBLIC" | "PRIVATE" | "DIRECT";
  name: string;
  unread: number;
};

export type ChatMessageView = {
  id: string;
  authorId: string;
  authorName: string;
  body: string; // empty once deleted
  deleted: boolean;
  createdAt: string;
  updatedAt: string;
};

export const MAX_MESSAGE_LENGTH = 4000;
