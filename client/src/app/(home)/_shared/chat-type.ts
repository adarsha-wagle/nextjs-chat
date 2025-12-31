export interface IUser {
  id: string;
  name: string;
  avatar: string;
  status: "online" | "offline";
  roomId: "general";
  socketId?: string;
  lastSeen?: string;
  joinedAt?: string;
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

export interface IMessage {
  id: string;
  senderId: string;
  roomId: "general";
  content: string;
  timestamp: string;
  isRead: boolean;
  isDelivered: boolean;
  replyTo?: IReply;
  reactions: IReaction[];
  receiverId: string;
}

export interface IConversation {
  id: string;
  participantId: string;
  messages: IMessage[];
  unreadCount: number;
}
