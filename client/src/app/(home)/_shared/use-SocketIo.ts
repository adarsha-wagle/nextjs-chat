"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { io, Socket, ManagerOptions, SocketOptions } from "socket.io-client";
import { IMessage, IUser } from "./chat-type";
import { API_URL } from "@/config/env";

// Define your custom events interface
export interface IServerToClientEvents {
  // User events
  "user:joined": (data: { user: IUser; onlineUsers: IUser[] }) => void;
  "user:online": (data: { user: IUser; onlineUsers: IUser[] }) => void;
  "user:offline": (data: {
    userId: string;
    username: string;
    onlineUsers: IUser[];
  }) => void;

  // Message events
  "message:sent": (data: { message: IMessage; tempId: string }) => void;
  "message:received": (data: { message: IMessage }) => void;
  "message:read": (data: {
    messageId: string;
    userId: string;
    username: string;
  }) => void;
  "messages:read": (data: {
    messageIds: string[];
    userId: string;
    username: string;
  }) => void;

  // Typing events
  "typing:update": (data: {
    userId: string;
    username: string;
    isTyping: boolean;
  }) => void;

  // Error
  error: (data: { message: string }) => void;
}

export interface IClientToServerEvents {
  "user:join": (data: {
    userId?: string;
    username: string;
    roomId?: string;
  }) => void;

  "messages:load": (data: {
    roomId?: string;
    page?: number;
    limit?: number;
  }) => void;
  "message:send": (data: {
    text: string;
    roomId?: string;
    tempId?: string;
  }) => void;
  "message:read": (data: { messageId: string; roomId?: string }) => void;
  "messages:read": (data: { messageIds: string[]; roomId?: string }) => void;

  // Typing events
  "typing:start": (data: { roomId?: string }) => void;
  "typing:stop": (data: { roomId?: string }) => void;
}

type UseSocketIOOptions = Partial<ManagerOptions & SocketOptions>;

interface IUseSocketIOReturn {
  socket: Socket<IServerToClientEvents, IClientToServerEvents> | null;
  isConnected: boolean;
  error: string | null;
  emit: <K extends keyof IClientToServerEvents>(
    event: K,
    ...args: Parameters<IClientToServerEvents[K]>
  ) => boolean;
}

export const useSocketIO = (
  options: UseSocketIOOptions = {}
): IUseSocketIOReturn => {
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Store socket in ref to keep same instance across renders
  const socketRef = useRef<Socket<
    IServerToClientEvents,
    IClientToServerEvents
  > | null>(null);

  // Store initialization flag
  const isInitialized = useRef(false);

  useEffect(() => {
    // Only initialize once
    if (isInitialized.current) return;
    isInitialized.current = true;

    const newSocket: Socket<IServerToClientEvents, IClientToServerEvents> = io(
      API_URL,
      {
        reconnection: true,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
        reconnectionAttempts: Infinity,
        transports: ["polling", "websocket"],
        ...options,
      }
    );

    socketRef.current = newSocket;

    // Connection Event Handlers
    newSocket.on("connect", () => {
      console.log("Socket.io Connected");
      setIsConnected(true);
      setError(null);
    });

    newSocket.on("disconnect", (reason) => {
      console.log("Socket.io Disconnected:", reason);
      setIsConnected(false);
    });

    newSocket.io.on("error", (err) => {
      console.error("Connection Error:", err.message);
      setError(err.message);
      setIsConnected(false);
    });

    newSocket.io.on("reconnect", (attemptNumber) => {
      console.log("Reconnected after", attemptNumber, "attempts");
      setIsConnected(true);
      setError(null);
    });

    newSocket.io.on("reconnect_attempt", (attemptNumber) => {
      console.log("Reconnection attempt:", attemptNumber);
    });

    newSocket.io.on("reconnect_error", (err) => {
      console.error("Reconnection error:", err.message);
      setError(err.message);
    });

    newSocket.io.on("reconnect_failed", () => {
      console.error("Reconnection failed");
      setError("Failed to reconnect to server");
    });

    return () => {
      console.log("Cleaning up socket connection");
      isInitialized.current = false;
      newSocket.close();
      socketRef.current = null;
    };
  }, []);

  const emit = useCallback(
    <K extends keyof IClientToServerEvents>(
      event: K,
      ...args: Parameters<IClientToServerEvents[K]>
    ): boolean => {
      if (socketRef.current && socketRef.current.connected) {
        socketRef.current.emit(event, ...args);
        return true;
      }
      console.warn(`Cannot emit "${String(event)}" - socket not connected`);
      return false;
    },
    []
  );

  return { socket: socketRef.current, isConnected, error, emit };
};
