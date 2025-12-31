"use client";

import {
  createContext,
  useContext,
  useState,
  ReactNode,
  useEffect,
} from "react";
import { IUser } from "./chat-type";
import {
  IClientToServerEvents,
  IServerToClientEvents,
  useSocketIO,
} from "./use-SocketIo";
import { Socket } from "socket.io-client";

interface IChatContext {
  selectedUser: IUser | null;
  setSelectedUser: (userId: IUser | null) => void;
  setIsSidebarOpen: (value: boolean) => void;
  isSidebarOpen: boolean;
  socketState: Socket<IServerToClientEvents, IClientToServerEvents> | null;
}

const ChatContext = createContext<IChatContext | undefined>(undefined);

interface TChatProviderProps {
  children: ReactNode;
}

// 4. Create typed provider
export function ChatProvider({ children }: TChatProviderProps) {
  const [selectedUser, setSelectedUser] = useState<IUser | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const { socket, isConnected } = useSocketIO();

  useEffect(() => {
    if (!socket || !isConnected) return;

    socket.emit("user:join", {
      username: "Adarsha",
      roomId: "general",
    });
  }, [socket, isConnected]);

  return (
    <ChatContext.Provider
      value={{
        selectedUser,
        setSelectedUser,
        setIsSidebarOpen,
        isSidebarOpen,
        socketState: socket,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
}

export function useChatContext(): IChatContext {
  const context = useContext(ChatContext);
  if (context === undefined) {
    throw new Error("useChatContext must be used within ChatProvider");
  }
  return context;
}
