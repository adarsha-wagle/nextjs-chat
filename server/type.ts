export interface IUser {
  id: string;
  name: string;
  avatar: string;
  status: "online" | "offline";
  roomId: "general";
  socketId?: string;
  lastSeen?: string;
  joinedAt?: string;
  lastMessage?: string;
  unreadCount?: number;
}

export interface IReaction {
  emoji: string;
  userId: string;
  userName: string;
}

export interface IReply {
  id: string;
  content: string;
  senderName: string;
}
type TMessageStatus = "sending" | "sent" | "failed";

export interface IMessage {
  id: string;
  senderId: string;
  receiverId: string;
  roomId: string;
  content: string;
  status: TMessageStatus;
  isRead: boolean;
  replyTo?: IReply;
  reactions: IReaction[];
  timestamp: string;
}
export interface IStorage {
  messages: IMessage[];
  users: Map<string, IUser>;
  socketToUserId: Map<string, string>;
  typingUsers: Set<string>;
  messageIdCounter: number;
}
