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

export interface IMessage {
  id: string;
  senderId: string;
  content: string;
  timestamp: Date;
  isRead: boolean;
  isDelivered: boolean;
  replyTo?: {
    id: string;
    content: string;
    senderName: string;
  };
  reactions: IReaction[];
}

export interface IConversation {
  id: string;
  participantId: string;
  messages: IMessage[];
  unreadCount: number;
}
