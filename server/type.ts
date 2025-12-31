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
  roomId: "general";
  content: string;
  timestamp: string;
  isRead: boolean;
  isDelivered: boolean;
  replyTo?: {
    id: string;
    content: string;
    senderName: string;
  };
  reactions: IReaction[];
  receiverId: string;
}
