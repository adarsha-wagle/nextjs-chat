import express, { Application, Request, Response } from "express";
import http, { Server as HTTPServer } from "http";
import { Server, Socket } from "socket.io";
import cors from "cors";

// ===== TYPES =====
export interface IUser {
  id: string;
  name: string;
  avatar: string;
  status: "online" | "offline";
  socketId?: string;
  lastSeen?: string;
  joinedAt?: string;
  activeRoom?: string;
}

export type TReactionType = "add" | "remove";

export interface IReaction {
  emoji: string;
  userId: string;
  userName: string;
}

type TMessageStatus = "sending" | "sent" | "failed";
type TRoomType = "general" | "private" | "group";

export interface IMessage {
  id: string;
  senderId: string;
  receiverId?: string; // For private DMs
  roomId: string;
  content: string;
  status: TMessageStatus;
  isRead: boolean;
  readBy: string[];
  reactions: IReaction[];
  timestamp: string;
}

export interface IRoom {
  id: string;
  type: TRoomType;
  name?: string; // For group chats
  participants: string[]; // User IDs
  createdBy?: string;
  createdAt: string;
}

export interface IStorage {
  messages: IMessage[];
  users: Map<string, IUser>;
  rooms: Map<string, IRoom>;
  socketToUserId: Map<string, string>;
  typingUsers: Map<string, Set<string>>; // roomId -> Set of typing userIds
  messageIdCounter: number;
}

// ===== CHAT SERVER =====
class ChatServer {
  public app: Application;
  public server: HTTPServer;
  public io: Server;

  private storage: IStorage = {
    messages: [],
    users: new Map(),
    rooms: new Map(),
    socketToUserId: new Map(),
    typingUsers: new Map(),
    messageIdCounter: 1,
  };

  constructor(private port: number = 5000) {
    this.app = express();
    this.server = http.createServer(this.app);
    this.io = new Server(this.server, {
      cors: { origin: "*", methods: ["GET", "POST"] },
    });

    this.initializeGeneralRoom();
    this.configureMiddleware();
    this.configureRoutes();
    this.configureSocket();
  }

  private initializeGeneralRoom() {
    this.storage.rooms.set("general", {
      id: "general",
      type: "general",
      name: "General Chat",
      participants: [],
      createdAt: new Date().toISOString(),
    });
  }

  private configureMiddleware() {
    this.app.use(cors());
    this.app.use(express.json());
  }

  private configureRoutes() {
    this.app.get("/health", (_req: Request, res: Response) =>
      res.json({ status: "ok", timestamp: new Date().toISOString() })
    );

    // Get messages with pagination
    this.app.get("/api/messages", (req: Request, res: Response) => {
      const roomId = this.asString(req.query.roomId) ?? "general";
      const page = this.asNumber(req.query.page, 1);
      const limit = this.asNumber(req.query.limit, 50);
      res.json(this.getMessageHistory(roomId, page, limit));
    });

    // Get all users
    this.app.get("/api/users", (_req: Request, res: Response) => {
      const allUsers = Array.from(this.storage.users.values());
      res.json({ users: allUsers, count: allUsers.length });
    });

    // Get all users with unread counts for a specific user
    this.app.get(
      "/api/users/:userId/contacts",
      (req: Request, res: Response) => {
        const userId = req.params.userId;
        const contacts = this.getUserContactsWithMeta(userId);
        res.json({ contacts });
      }
    );

    // Get stats
    this.app.get("/api/stats", (_req: Request, res: Response) => {
      const allUsers = Array.from(this.storage.users.values());
      const onlineCount = allUsers.filter((u) => u.status === "online").length;

      res.json({
        totalMessages: this.storage.messages.length,
        onlineUsers: onlineCount,
        totalUsers: this.storage.users.size,
        totalRooms: this.storage.rooms.size,
      });
    });

    // Get rooms for a user
    this.app.get("/api/rooms/:userId", (req: Request, res: Response) => {
      const userId = req.params.userId;
      const rooms = this.getUserRooms(userId);
      res.json({ rooms });
    });

    // Clear messages (for testing)
    this.app.delete("/api/messages", (_req: Request, res: Response) => {
      this.storage.messages = [];
      this.storage.messageIdCounter = 1;
      res.json({ message: "All messages cleared" });
    });
  }

  private configureSocket() {
    this.io.on("connection", (socket: Socket) => {
      console.log(`User connected: ${socket.id}`);

      socket.on("user:join", ({ user }: { user: Partial<IUser> }) =>
        this.handleUserJoin(socket, user)
      );

      socket.on(
        "message:send",
        ({ msg, tempId }: { msg: Partial<IMessage>; tempId: string }) =>
          this.handleMessageSend(socket, msg, tempId)
      );

      socket.on(
        "group:create",
        ({
          name,
          participantIds,
        }: {
          name: string;
          participantIds: string[];
        }) => this.handleGroupCreate(socket, name, participantIds)
      );

      socket.on("room:active", ({ roomId }: { roomId: string }) => {
        const userId = this.storage.socketToUserId.get(socket.id);

        if (!userId) return;

        const user = this.storage.users.get(userId);
        if (!user) return;
        console.log("active room", roomId);
        user.activeRoom = roomId;
      });

      socket.on("typing:start", ({ roomId }: { roomId: string }) =>
        this.handleTyping(socket, roomId, true)
      );

      socket.on("typing:stop", ({ roomId }: { roomId: string }) =>
        this.handleTyping(socket, roomId, false)
      );

      socket.on(
        "message:read",
        ({ messageId, roomId }: { messageId: string; roomId: string }) =>
          this.handleMessageRead(socket, messageId, roomId)
      );

      socket.on(
        "message:reaction",
        ({
          messageId,
          emoji,
          type,
        }: {
          messageId: string;
          emoji: string;
          type: TReactionType;
        }) => {
          if (type === "add") this.handleReactionAdd(socket, messageId, emoji);
          else this.handleReactionRemove(socket, messageId, emoji);
        }
      );

      socket.on("messages:readAll", ({ roomId }: { roomId: string }) =>
        this.handleAllMessagesRead(socket, roomId)
      );

      socket.on("disconnect", () => this.handleDisconnect(socket));
      socket.on("error", (err) => console.error("Socket error:", err));
    });
  }

  private handleUserJoin(socket: Socket, user: Partial<IUser>) {
    const currUser: IUser = {
      id: user.id || socket.id,
      name: user.name || this.getRandomName(),
      avatar: user.avatar || this.getRandomAvatar(),
      socketId: socket.id,
      status: "online",
      joinedAt: new Date().toISOString(),
    };

    this.storage.users.set(currUser.id, currUser);
    this.storage.socketToUserId.set(socket.id, currUser.id);

    // Join general room
    socket.join("general");
    const generalRoom = this.storage.rooms.get("general");
    if (generalRoom && !generalRoom.participants.includes(currUser.id)) {
      generalRoom.participants.push(currUser.id);
    }

    // Join all rooms user is part of
    this.storage.rooms.forEach((room) => {
      if (room.participants.includes(currUser.id)) {
        socket.join(room.id);
      }
    });

    socket.emit("user:joined", {
      user: currUser,
      contacts: this.getUserContactsWithMeta(currUser.id),
    });

    // Notify all other users about this user coming online
    socket.broadcast.emit("user:status", {
      userId: currUser.id,
      status: "online",
      user: currUser,
    });

    // Update contacts for all other users
    this.broadcastContactsUpdate(currUser.id);
  }

  private handleMessageSend(
    socket: Socket,
    msg: Partial<IMessage>,
    tempId: string
  ) {
    const userId = this.storage.socketToUserId.get(socket.id);
    if (!userId) return;

    const user = this.storage.users.get(userId);
    if (!user) return;

    let roomId: string;
    let roomType: TRoomType;

    // Determine room type and ID
    if (msg.roomId) {
      roomId = msg.roomId;
      const room = this.storage.rooms.get(roomId);
      roomType = room?.type || "general";
    } else if (msg.receiverId) {
      // Private DM
      roomId = this.getPrivateRoomId(userId, msg.receiverId);
      roomType = "private";

      // Create room if it doesn't exist
      if (!this.storage.rooms.has(roomId)) {
        this.createPrivateRoom(roomId, userId, msg.receiverId);
      }

      // Make sure both users are in the room
      socket.join(roomId);
      const receiverSocketId = this.storage.users.get(msg.receiverId)?.socketId;
      if (receiverSocketId) {
        this.io.sockets.sockets.get(receiverSocketId)?.join(roomId);
      }
    } else {
      roomId = "general";
      roomType = "general";
    }

    const message: IMessage = {
      id: `msg_${this.storage.messageIdCounter++}`,
      senderId: userId,
      receiverId: msg.receiverId,
      content: msg.content || "",
      reactions: msg.reactions || [],
      roomId: roomId,
      timestamp: new Date().toISOString(),
      status: "sent",
      isRead: false,
      readBy: [userId], // Sender has read their own message
    };

    this.storage.messages.push(message);

    // Emit to sender
    socket.emit("message:sent", { message, tempId });

    // Emit to others in room
    socket.to(roomId).emit("message:received", { message });

    console.log("handle message send func");

    // Update contacts for all participants
    const room = this.storage.rooms.get(roomId);
    console.log("room", room);
    if (room) {
      room.participants.forEach((participantId) => {
        const participantSocket =
          this.storage.users.get(participantId)?.socketId;

        if (participantSocket) {
          this.io.to(participantSocket).emit("contacts:update", {
            contacts: this.getUserContactsWithMeta(participantId),
          });
        }
      });
    }
  }

  private handleGroupCreate(
    socket: Socket,
    name: string,
    participantIds: string[]
  ) {
    const userId = this.storage.socketToUserId.get(socket.id);
    if (!userId) return;

    const roomId = `group_${Date.now()}_${Math.random()
      .toString(36)
      .substr(2, 9)}`;
    const participants = [userId, ...participantIds];

    const room: IRoom = {
      id: roomId,
      type: "group",
      name: name,
      participants: participants,
      createdBy: userId,
      createdAt: new Date().toISOString(),
    };

    this.storage.rooms.set(roomId, room);

    // Add all participants to the room
    participants.forEach((participantId) => {
      const participantSocket = this.storage.users.get(participantId)?.socketId;
      if (participantSocket) {
        this.io.sockets.sockets.get(participantSocket)?.join(roomId);
      }
    });

    // Notify all participants
    this.io.to(roomId).emit("group:created", { room });
  }

  private handleTyping(socket: Socket, roomId: string, isTyping: boolean) {
    const userId = this.storage.socketToUserId.get(socket.id);
    if (!userId) return;

    if (!this.storage.typingUsers.has(roomId)) {
      this.storage.typingUsers.set(roomId, new Set());
    }

    const typingSet = this.storage.typingUsers.get(roomId)!;

    if (isTyping) {
      typingSet.add(userId);
    } else {
      typingSet.delete(userId);
    }

    // Emit to others in the room
    socket.to(roomId).emit("typing:update", {
      roomId,
      typingUsers: Array.from(typingSet),
      isTyping,
      userId,
    });
  }

  private handleMessageRead(socket: Socket, messageId: string, roomId: string) {
    const userId = this.storage.socketToUserId.get(socket.id);
    if (!userId) return;

    const message = this.storage.messages.find((msg) => msg.id === messageId);
    if (!message) return;

    if (!message.readBy.includes(userId)) {
      message.readBy.push(userId);
    }

    // Mark as read if all participants have read (for private chats)
    const room = this.storage.rooms.get(roomId);
    if (room && room.type === "private") {
      message.isRead = message.readBy.length >= room.participants.length;
    }

    console.log(
      "message reading data",
      messageId,
      userId,
      message.readBy,
      roomId
    );

    this.io.to(roomId).emit("message:read", {
      messageId,
      userId,
      readBy: message.readBy,
    });
  }
  private handleAllMessagesRead(socket: Socket, roomId: string) {
    const userId = this.storage.socketToUserId.get(socket.id);
    if (!userId) return;
    console.log("reading all", roomId);

    const room = this.storage.rooms.get(roomId);
    console.log("got room?", room);
    if (!room) return;

    console.log("before changing", this.storage.messages);

    this.storage.messages.forEach((message) => {
      if (
        message.roomId === roomId &&
        !message.readBy.includes(userId) &&
        message.senderId !== userId
      ) {
        message.readBy.push(userId);

        // For private chats, mark fully read if both users read it
        if (room.type === "private") {
          message.isRead = message.readBy.length >= room.participants.length;
        }
      }
    });

    console.log("before emitting", this.storage.messages);

    // Notify room
    this.io.to(roomId).emit("messages:readAll", {
      readBy: [userId],
    });
    if (room) {
      room.participants.forEach((participantId) => {
        const participantSocket =
          this.storage.users.get(participantId)?.socketId;
        if (participantSocket) {
          this.io.to(participantSocket).emit("contacts:update", {
            contacts: this.getUserContactsWithMeta(participantId),
          });
        }
      });
    }
  }

  private handleReactionAdd(socket: Socket, messageId: string, emoji: string) {
    const userId = this.storage.socketToUserId.get(socket.id);
    if (!userId) return;

    const user = this.storage.users.get(userId);
    if (!user) return;

    const message = this.storage.messages.find((msg) => msg.id === messageId);
    if (!message) return;

    // Check if user already reacted with this emoji
    const existingReaction = message.reactions.find(
      (r) => r.userId === userId && r.emoji === emoji
    );

    if (existingReaction) {
      // User already reacted with this emoji, don't add duplicate
      return;
    }

    // Add the reaction
    const newReaction: IReaction = {
      emoji,
      userId,
      userName: user.name,
    };

    message.reactions.push(newReaction);

    console.log("message reaction", message.reactions);

    // Broadcast to all users in the room except the one who initiated it
    socket.broadcast.to(message.roomId).emit("message:reactionUpdated", {
      messageId,
      reactions: message.reactions,
      action: "add",
    });
  }

  // NEW: Handle removing a reaction from a message
  private handleReactionRemove(
    socket: Socket,
    messageId: string,
    emoji: string
  ) {
    const userId = this.storage.socketToUserId.get(socket.id);
    if (!userId) return;

    const message = this.storage.messages.find((msg) => msg.id === messageId);
    if (!message) return;

    // Find and remove the reaction
    const reactionIndex = message.reactions.findIndex(
      (r) => r.userId === userId && r.emoji === emoji
    );

    if (reactionIndex === -1) {
      // Reaction doesn't exist
      return;
    }

    message.reactions.splice(reactionIndex, 1);

    // Broadcast to all users in the room except the one who initiated it
    socket.broadcast.to(message.roomId).emit("message:reactionUpdated", {
      messageId,
      reactions: message.reactions,
      action: "add",
    });
    console.log(
      `User ${userId} removed reaction ${emoji} from message ${messageId}`
    );
  }

  private handleDisconnect(socket: Socket) {
    const userId = this.storage.socketToUserId.get(socket.id);
    if (!userId) return;

    const user = this.storage.users.get(userId);
    if (user) {
      user.status = "offline";
      user.lastSeen = new Date().toISOString();

      // Remove from all typing indicators
      this.storage.typingUsers.forEach((typingSet, roomId) => {
        if (typingSet.has(userId)) {
          typingSet.delete(userId);
          this.io.to(roomId).emit("typing:update", {
            roomId,
            typingUsers: Array.from(typingSet),
            isTyping: false,
            userId,
          });
        }
      });

      // Notify all other users about status change
      socket.broadcast.emit("user:status", {
        userId: user.id,
        status: "offline",
        user: user,
        lastSeen: user.lastSeen,
      });

      // Update contacts for all other users
      this.broadcastContactsUpdate(userId);

      console.log(`${user.name} disconnected`);
    }

    this.storage.socketToUserId.delete(socket.id);
  }

  // ===== HELPER METHODS =====

  private getPrivateRoomId(userId1: string, userId2: string): string {
    return [userId1, userId2].sort().join("-");
  }

  private createPrivateRoom(roomId: string, userId1: string, userId2: string) {
    const room: IRoom = {
      id: roomId,
      type: "private",
      participants: [userId1, userId2],
      createdAt: new Date().toISOString(),
    };
    this.storage.rooms.set(roomId, room);
  }

  private getMessageHistory(roomId: string, page: number, limit: number) {
    const roomMessages = this.storage.messages.filter(
      (msg) => msg.roomId === roomId
    );
    const total = roomMessages.length;
    const startIndex = Math.max(0, total - page * limit);
    const endIndex = total - (page - 1) * limit;

    return {
      messages: roomMessages.slice(startIndex, endIndex),
      hasMore: startIndex > 0,
      total,
      page,
      limit,
    };
  }

  private getUnreadCount(userId: string, roomId: string): number {
    const user = this.storage.users.get(userId);
    if (!user) return 0;

    console.log("roomd id", roomId);

    // If user is currently in this room, no unread count
    if (user.activeRoom === roomId) return 0;

    return this.storage.messages.filter(
      (m) =>
        m.roomId === roomId &&
        !m.readBy.includes(userId) &&
        m.senderId !== userId
    ).length;
  }

  private getLastMessageForRoom(roomId: string): IMessage | null {
    const msgs = this.storage.messages.filter((m) => m.roomId === roomId);
    return msgs.length ? msgs[msgs.length - 1] : null;
  }

  private broadcastContactsUpdate(excludeUserId?: string) {
    // Update contacts for all users except the one specified
    this.storage.users.forEach((user) => {
      if (user.socketId && user.id !== excludeUserId) {
        this.io.to(user.socketId).emit("contacts:update", {
          contacts: this.getUserContactsWithMeta(user.id),
        });
      }
    });
  }

  private getUserContactsWithMeta(userId: string) {
    const contacts: any[] = [];

    // Get all users except current user
    this.storage.users.forEach((user) => {
      if (user.id !== userId) {
        const privateRoomId = this.getPrivateRoomId(userId, user.id);
        const lastMessage = this.getLastMessageForRoom(privateRoomId);
        const unreadCount = this.getUnreadCount(userId, privateRoomId);

        console.log("unread count", unreadCount);

        contacts.push({
          ...user,
          roomId: privateRoomId,
          lastMessage,
          unreadCount,
        });
      }
    });

    // Get all group rooms
    this.storage.rooms.forEach((room) => {
      if (room.type === "group" && room.participants.includes(userId)) {
        const lastMessage = this.getLastMessageForRoom(room.id);
        const unreadCount = this.getUnreadCount(userId, room.id);

        contacts.push({
          id: room.id,
          name: room.name,
          avatar: `https://api.dicebear.com/7.x/initials/svg?seed=${room.name}`,
          status: "online",
          roomId: room.id,
          type: "group",
          lastMessage,
          unreadCount,
        });
      }
    });

    return contacts;
  }

  private getUserRooms(userId: string) {
    const rooms: any[] = [];

    this.storage.rooms.forEach((room) => {
      if (room.participants.includes(userId)) {
        const lastMessage = this.getLastMessageForRoom(room.id);
        const unreadCount = this.getUnreadCount(userId, room.id);

        rooms.push({
          ...room,
          lastMessage,
          unreadCount,
        });
      }
    });

    return rooms;
  }

  private asString(value: unknown): string | undefined {
    if (typeof value === "string") return value;
    if (Array.isArray(value)) return value[0] as string;
    return undefined;
  }

  private asNumber(value: unknown, fallback: number): number {
    const n = Number(this.asString(value));
    return Number.isFinite(n) ? n : fallback;
  }

  private getRandomName() {
    return `user-${Math.floor(Math.random() * 10000)}`;
  }

  private getRandomAvatar() {
    return `https://api.dicebear.com/7.x/avataaars/svg?seed=${crypto.randomUUID()}`;
  }

  public start() {
    this.server.listen(this.port, "0.0.0.0", () => {
      console.log(`🚀 Chat Server running on port ${this.port}`);
    });

    process.on("SIGTERM", () => {
      console.log("SIGTERM received, closing server...");
      this.server.close(() => {
        console.log("Server closed");
        process.exit(0);
      });
    });
  }
}

// Start the server
const chatServer = new ChatServer(5000);
chatServer.start();
