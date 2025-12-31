import express, { Application, Request, Response } from "express";
import http, { Server as HTTPServer } from "http";
import { Server, Socket } from "socket.io";
import cors from "cors";
import { IUser, IMessage, IStorage } from "./type";

class ChatServer {
  public app: Application;
  public server: HTTPServer;
  public io: Server;

  private storage: IStorage = {
    messages: [],
    users: new Map(),
    socketToUserId: new Map(),
    typingUsers: new Set(),
    messageIdCounter: 1,
  };

  constructor(private port: number = 5000) {
    this.app = express();
    this.server = http.createServer(this.app);
    this.io = new Server(this.server, {
      cors: { origin: "*", methods: ["GET", "POST"] },
    });

    this.configureMiddleware();
    this.configureRoutes();
    this.configureSocket();
  }

  private configureMiddleware() {
    this.app.use(cors());
    this.app.use(express.json());
  }

  private configureRoutes() {
    this.app.get("/health", (_req: Request, res: Response) =>
      res.json({ status: "ok", timestamp: new Date().toISOString() })
    );

    this.app.get("/api/messages", (req: Request, res: Response) => {
      const roomId = this.asString(req.query.roomId) ?? "general";
      const page = this.asNumber(req.query.page, 1);
      const limit = this.asNumber(req.query.limit, 50);
      res.json(this.getMessageHistory(roomId, page, limit));
    });

    this.app.get("/api/stats", (_req: Request, res: Response) => {
      res.json({
        totalMessages: this.storage.messages.length,
        onlineUsers: this.storage.users.size,
        typingUsers: this.storage.typingUsers.size,
      });
    });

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
        ({ msg, tempId }: { msg: IMessage; tempId: string }) =>
          this.handleMessageSend(socket, msg, tempId)
      );

      socket.on("typing:start", ({ receiverId }) =>
        this.handleTyping(socket, receiverId, true)
      );
      socket.on("typing:stop", ({ receiverId }) =>
        this.handleTyping(socket, receiverId, false)
      );

      socket.on("message:read", ({ messageId, roomId }) =>
        this.handleMessageRead(socket, messageId, roomId)
      );

      socket.on("messages:read", ({ messageIds, roomId }) =>
        this.handleMessagesRead(socket, messageIds, roomId)
      );

      socket.on("disconnect", () => this.handleDisconnect(socket));
      socket.on("error", (err) => console.error("Socket error:", err));
    });
  }

  private handleUserJoin(socket: Socket, user: Partial<IUser>) {
    const roomId = user.roomId || "general";
    const currUser: IUser = {
      id: user.id || socket.id,
      name: user.name || this.getRandomName(),
      avatar: user.avatar || this.getRandomAvatar(),
      socketId: socket.id,
      roomId,
      status: "online",
      joinedAt: new Date().toISOString(),
    };

    this.storage.users.set(currUser.id, currUser);
    this.storage.socketToUserId.set(socket.id, currUser.id);
    socket.join(roomId);

    socket.emit("user:joined", {
      user: currUser,
      onlineUsers: this.getOnlineUsers(roomId),
    });
    socket
      .to(roomId)
      .emit("user:online", { onlineUsers: this.getOnlineUsers(roomId) });
  }

  private handleMessageSend(socket: Socket, msg: IMessage, tempId: string) {
    const userId = this.storage.socketToUserId.get(socket.id);
    if (!userId) return;

    const user = this.storage.users.get(userId);
    if (!user) return;

    let roomId: string = msg.roomId || user.roomId;
    if (!roomId && msg.receiverId) {
      roomId = [user.id, msg.receiverId].sort().join("-");
      socket.join(roomId);
      const receiverSocketId = this.storage.users.get(msg.receiverId)?.socketId;
      if (receiverSocketId)
        this.io.sockets.sockets.get(receiverSocketId)?.join(roomId);
    }

    const message: IMessage = {
      id: `msg_${this.storage.messageIdCounter++}`,
      senderId: userId,
      content: msg.content || "",
      reactions: msg.reactions || [],
      roomId,
      timestamp: new Date().toISOString(),
      status: "sent",
      isRead: false,
      replyTo: msg.replyTo,
      receiverId: msg.receiverId || "",
    };

    this.storage.messages.push(message);
    socket.emit("message:sent", { message, tempId });
    socket.to(roomId).emit("message:received", { message });
  }

  private handleTyping(socket: Socket, receiverId: string, isTyping: boolean) {
    const userId = this.storage.socketToUserId.get(socket.id);
    if (!userId) return;

    const roomId = [userId, receiverId].sort().join("-");
    socket.join(roomId);
    const receiverSocketId = this.storage.users.get(receiverId)?.socketId;
    if (receiverSocketId)
      this.io.sockets.sockets.get(receiverSocketId)?.join(roomId);

    if (isTyping) this.storage.typingUsers.add(socket.id);
    else this.storage.typingUsers.delete(socket.id);

    socket.to(roomId).emit("typing:update", { userId, isTyping });
  }

  private handleMessageRead(
    socket: Socket,
    messageId: string,
    roomId?: string
  ) {
    const userId = this.storage.socketToUserId.get(socket.id);
    if (!userId) return;

    const message = this.storage.messages.find((msg) => msg.id === messageId);
    if (message) message.isRead = true;

    this.io.to(roomId || message?.roomId || "general").emit("message:read", {
      messageId,
      userId,
    });
  }

  private handleMessagesRead(
    socket: Socket,
    messageIds: string[],
    roomId?: string
  ) {
    const userId = this.storage.socketToUserId.get(socket.id);
    if (!userId) return;

    messageIds.forEach((id) => {
      const message = this.storage.messages.find((msg) => msg.id === id);
      if (message) message.isRead = true;
    });

    this.io
      .to(roomId || "general")
      .emit("messages:read", { messageIds, userId });
  }

  private handleDisconnect(socket: Socket) {
    const userId = this.storage.socketToUserId.get(socket.id);
    if (!userId) return;

    const user = this.storage.users.get(userId);
    if (user) {
      this.storage.typingUsers.delete(socket.id);
      socket.to(user.roomId).emit("user:online", {
        onlineUsers: this.markUserOffline(userId),
      });
      console.log(`${user.name} disconnected`);
    }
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

  private getOnlineUsers(roomId: string) {
    return Array.from(this.storage.users.values()).filter(
      (u) => u.roomId === roomId
    );
  }

  private markUserOffline(userId: string) {
    return Array.from(this.storage.users.values()).map((u) => {
      if (u.id === userId) u.status = "offline";
      return u;
    });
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
    this.server.listen(this.port, () => {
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

export { ChatServer };
