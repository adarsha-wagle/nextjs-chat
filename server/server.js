// server.js
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
});

// In-memory storage
const storage = {
  messages: [],
  users: new Map(),
  typingUsers: new Set(),
  messageIdCounter: 1,
};

// Helper functions
const generateMessageId = () => `msg_${storage.messageIdCounter++}`;

const createMessage = (userId, username, text, roomId = "general") => ({
  id: generateMessageId(),
  userId,
  username,
  text,
  roomId,
  timestamp: new Date().toISOString(),
  readBy: [userId],
  status: "sent",
});

const getMessageHistory = (roomId = "general", page = 1, limit = 50) => {
  const roomMessages = storage.messages.filter((msg) => msg.roomId === roomId);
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
};

const getOnlineUsers = (roomId = "general") => {
  return Array.from(storage.users.values()).filter(
    (user) => user.roomId === roomId
  );
};

const getUserById = (userId) => storage.users.get(userId);

// Socket.IO event handlers
io.on("connection", (socket) => {
  console.log(`User connected: ${socket.id}`);

  // User joins the chat
  socket.on("user:join", ({ userId, username, roomId = "general" }) => {
    const user = {
      id: userId || socket.id,
      socketId: socket.id,
      username: username || `User_${socket.id.substring(0, 5)}`,
      roomId,
      joinedAt: new Date().toISOString(),
      status: "online",
    };

    storage.users.set(socket.id, user);
    socket.join(roomId);

    // Send current user info
    socket.emit("user:joined", {
      user,
      onlineUsers: getOnlineUsers(roomId),
    });

    // Notify others
    socket.to(roomId).emit("user:online", {
      user,
      onlineUsers: getOnlineUsers(roomId),
    });

    console.log(`${user.username} joined room: ${roomId}`);
  });

  // Load message history
  socket.on("messages:load", ({ roomId = "general", page = 1, limit = 50 }) => {
    const history = getMessageHistory(roomId, page, limit);
    socket.emit("messages:history", history);
  });

  // Send message
  socket.on("message:send", ({ text, roomId = "general", tempId }) => {
    const user = getUserById(socket.id);

    if (!user) {
      socket.emit("error", { message: "User not found. Please join first." });
      return;
    }

    const message = createMessage(user.id, user.username, text, roomId);
    storage.messages.push(message);

    // Send to sender with confirmation
    socket.emit("message:sent", {
      message,
      tempId,
    });

    // Broadcast to others in room
    socket.to(roomId).emit("message:received", { message });

    console.log(`Message from ${user.username}: ${text}`);
  });

  // Typing indicator
  socket.on("typing:start", ({ roomId = "general" }) => {
    const user = getUserById(socket.id);
    if (!user) return;

    storage.typingUsers.add(socket.id);
    socket.to(roomId).emit("typing:update", {
      userId: user.id,
      username: user.username,
      isTyping: true,
    });
  });

  socket.on("typing:stop", ({ roomId = "general" }) => {
    const user = getUserById(socket.id);
    if (!user) return;

    storage.typingUsers.delete(socket.id);
    socket.to(roomId).emit("typing:update", {
      userId: user.id,
      username: user.username,
      isTyping: false,
    });
  });

  // Read receipts
  socket.on("message:read", ({ messageId, roomId = "general" }) => {
    const user = getUserById(socket.id);
    if (!user) return;

    const message = storage.messages.find((msg) => msg.id === messageId);
    if (message && !message.readBy.includes(user.id)) {
      message.readBy.push(user.id);

      // Notify message sender
      io.to(roomId).emit("message:read", {
        messageId,
        userId: user.id,
        username: user.username,
      });
    }
  });

  // Mark multiple messages as read
  socket.on("messages:read", ({ messageIds, roomId = "general" }) => {
    const user = getUserById(socket.id);
    if (!user) return;

    messageIds.forEach((messageId) => {
      const message = storage.messages.find((msg) => msg.id === messageId);
      if (message && !message.readBy.includes(user.id)) {
        message.readBy.push(user.id);
      }
    });

    io.to(roomId).emit("messages:read", {
      messageIds,
      userId: user.id,
      username: user.username,
    });
  });

  // User disconnects
  socket.on("disconnect", () => {
    const user = getUserById(socket.id);

    if (user) {
      storage.typingUsers.delete(socket.id);
      storage.users.delete(socket.id);

      // Notify others
      io.to(user.roomId).emit("user:offline", {
        userId: user.id,
        username: user.username,
        onlineUsers: getOnlineUsers(user.roomId),
      });

      console.log(`${user.username} disconnected`);
    } else {
      console.log(`User disconnected: ${socket.id}`);
    }
  });

  // Error handling
  socket.on("error", (error) => {
    console.error("Socket error:", error);
  });
});

// REST API endpoints for testing
app.get("/api/messages", (req, res) => {
  const { roomId = "general", page = 1, limit = 50 } = req.query;
  res.json(getMessageHistory(roomId, parseInt(page), parseInt(limit)));
});

app.get("/api/users", (req, res) => {
  const { roomId = "general" } = req.query;
  res.json(getOnlineUsers(roomId));
});

app.get("/api/stats", (req, res) => {
  res.json({
    totalMessages: storage.messages.length,
    onlineUsers: storage.users.size,
    typingUsers: storage.typingUsers.size,
  });
});

app.delete("/api/messages", (req, res) => {
  storage.messages = [];
  storage.messageIdCounter = 1;
  res.json({ message: "All messages cleared" });
});

// Health check
app.get("/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

const PORT = 5000;

server.listen(PORT, () => {
  console.log(`
  ======================================
  🚀 Chat Server Running!
  ======================================
  Port: ${PORT}
  Socket.IO: ws://localhost:${PORT}
  API: http://localhost:${PORT}/api
  ======================================
  
  API Endpoints:
  - GET  /health
  - GET  /api/messages?roomId=general&page=1&limit=50
  - GET  /api/users?roomId=general
  - GET  /api/stats
  - DELETE /api/messages
  
  Socket.IO Events:
  
  Client -> Server:
  - user:join { userId, username, roomId }
  - messages:load { roomId, page, limit }
  - message:send { text, roomId, tempId }
  - typing:start { roomId }
  - typing:stop { roomId }
  - message:read { messageId, roomId }
  - messages:read { messageIds, roomId }
  
  Server -> Client:
  - user:joined { user, onlineUsers }
  - user:online { user, onlineUsers }
  - user:offline { userId, username, onlineUsers }
  - messages:history { messages, hasMore, total, page }
  - message:sent { message, tempId }
  - message:received { message }
  - typing:update { userId, username, isTyping }
  - message:read { messageId, userId, username }
  - messages:read { messageIds, userId, username }
  - error { message }
  ======================================
  `);
});

// Graceful shutdown
process.on("SIGTERM", () => {
  console.log("SIGTERM received, closing server...");
  server.close(() => {
    console.log("Server closed");
    process.exit(0);
  });
});

module.exports = { app, server, io };
