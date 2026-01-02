import { useEffect, useState } from "react";

import { MessageInput } from "./message-input";
import ChatHeader from "./chat-header";
import { IUser } from "../_shared/chat-type";
import MessageList from "./message-list";
import { useChatQuery } from "../_hooks/use-chat-query";
import { TypingIndicator } from "./typing-indicator";
import { Socket } from "socket.io-client";
import {
  IClientToServerEvents,
  IServerToClientEvents,
} from "@/hooks/use-SocketIo";

type TChatAreaProps = {
  selectedUser: IUser;
  socketState: Socket<IServerToClientEvents, IClientToServerEvents>;
  currentUser: IUser;
};

export function ChatArea({
  selectedUser,
  socketState,
  currentUser,
}: TChatAreaProps) {
  const [isTyping, setIsTyping] = useState<boolean>(false);
  const chatQuery = useChatQuery();

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isFetching,
  } = chatQuery.useConversationMessages(selectedUser?.id, currentUser.id);

  const sendMessageMutation = chatQuery.useSendMessage(
    currentUser.id,
    selectedUser.id
  );
  const updateMessageStatusMutation = chatQuery.useUpdateMessageStatus(
    selectedUser.id
  );
  const addReceivedMessageMutation = chatQuery.useAddReceivedMessage();

  // Mark all messages as read when conversation is opened and run only once
  useEffect(() => {
    if (!selectedUser?.id) return;

    // Mark all messages as read when conversation is opened after some delay
    const timer = setTimeout(() => {
      socketState.emit("messages:readAll", {
        roomId: [currentUser.id, selectedUser.id].sort().join("-"),
      });
    }, 300);

    return () => clearTimeout(timer);
  }, [socketState, selectedUser?.id, currentUser.id]);

  // Listen for message sent & read confirmation
  useEffect(() => {
    // Update message staus from sending to sent
    socketState.on("message:sent", (data) => {
      updateMessageStatusMutation.mutate({
        tempId: data.tempId,
        serverId: data.message.id,
        case: "msgStatus",
      });
    });
    // Update single message read status
    socketState.on("message:read", (data) => {
      console.log("read data", data);
      updateMessageStatusMutation.mutate({
        serverId: data.messageId,
        isRead: true,
        readBy: data.readBy,
        case: "read",
      });
    });
    // Mark all messages as read by other user
    socketState.on("messages:readAll", (data) => {
      console.log("read all data", data);
      updateMessageStatusMutation.mutate({
        readBy: data.readBy,
        case: "readAll",
      });
    });

    // Listen For Reaction Change
    socketState.on("message:reactionUpdated", (data) => {
      console.log("hello from reaction", data);
      updateMessageStatusMutation.mutate({
        serverId: data.messageId,
        reactions: data.reactions,
        case: "reaction",
      });
    });

    return () => {
      socketState?.off("message:sent");
      socketState?.off("message:read");
      socketState?.off("messages:readAll");
      socketState?.off("message:reactionUpdated");
    };
  }, [socketState, updateMessageStatusMutation]);

  // Listen for incoming message
  useEffect(() => {
    socketState.on("message:received", (data) => {
      // For single message Only Emit the message as read when the selected user id equals to the sender id
      if (selectedUser.id === data.message.senderId) {
        socketState.emit("message:read", {
          messageId: data.message.id,
          roomId: data.message.roomId,
        });
      }
      addReceivedMessageMutation.mutate(data.message);
    });

    return () => {
      socketState?.off("message:received");
    };
  }, [socketState, addReceivedMessageMutation, selectedUser.id]);

  // Listen For Typing Events
  useEffect(() => {
    socketState.on("typing:update", (data) => {
      console;
      setIsTyping(data.isTyping);
    });
    return () => {
      socketState?.off("typing:update");
    };
  });

  const handleSend = (content: string) => {
    if (!selectedUser?.id) return;
    sendMessageMutation.mutate({
      content,
      receiverId: selectedUser?.id,
    });
  };

  return (
    <div className="flex h-full flex-col bg-background w-full ">
      {/* Header */}
      <ChatHeader selectedUser={selectedUser} />

      {/* Messages */}
      <MessageList
        messages={data?.messages || []}
        isLoading={isLoading || isFetching}
        hasMore={hasNextPage}
        isFetchingMore={isFetchingNextPage || isFetching}
        onLoadMore={fetchNextPage}
      />

      {/* Input */}
      <div className="border-t border-border bg-card p-4 relative">
        {isTyping && (
          <TypingIndicator
            userName={selectedUser?.name || ""}
            className="bg-card -top-4 left-4 absolute"
          />
        )}
        <MessageInput selectedUserId={selectedUser?.id} onSend={handleSend} />
      </div>
    </div>
  );
}
