import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

import { MessageInput } from "./message-input";
import ChatHeader from "./chat-header";
import { IMessage } from "../_shared/chat-type";
import { currentUser } from "../_shared/data";
import { useChatContext } from "../_shared/chat-provider";
import MessageList from "./message-list";
import { useChatQuery } from "../_hooks/use-chat-query";
import { TypingIndicator } from "./typing-indicator";
// import { useSocketIO } from "../_shared/use-SocketIo";

export function ChatArea() {
  const [replyTo, setReplyTo] = useState<IMessage | null>(null);
  const { selectedUser, socketState } = useChatContext();
  const [isTyping, setIsTyping] = useState<boolean>(false);

  const chatQuery = useChatQuery();

  const { data: messages = [] } = chatQuery.useConversationMessages(
    selectedUser?.id
  );
  const sendMessageMutation = chatQuery.useSendMessage(
    currentUser.id,
    selectedUser?.id || ""
  );
  const updateMessageStatusMutation = chatQuery.useUpdateMessageStatus(
    selectedUser?.id || ""
  );
  const addReceivedMessageMutation = chatQuery.useAddReceivedMessage();

  // const { emit } = useSocketIO();

  // Listen for message sent confirmation
  useEffect(() => {
    if (!socketState) return;
    socketState.on("message:sent", (data) => {
      console.log("message sent", data);
      updateMessageStatusMutation.mutate({
        tempId: data.tempId,
        serverId: data.message.id,
      });
    });
    return () => {
      socketState?.off("message:sent");
    };
  }, [socketState, updateMessageStatusMutation]);

  // Listen for incoming message
  useEffect(() => {
    if (!socketState) return;
    socketState.on("message:received", (data) => {
      console.log("message received", data);
      addReceivedMessageMutation.mutate(data.message);
    });

    return () => {
      socketState?.off("message:received");
    };
  }, [socketState, addReceivedMessageMutation]);

  useEffect(() => {
    if (!socketState) return;
    socketState.on("typing:update", (data) => {
      setIsTyping(data.isTyping);
    });
  });

  const handleSend = (content: string) => {
    if (!selectedUser?.id) return;
    sendMessageMutation.mutate({
      content,
      receiverId: selectedUser?.id,
      replyTo: undefined,
    });
    setReplyTo(null);
  };

  if (!selectedUser) {
    return (
      <div className={cn("flex-1 min-w-0")}>
        <div className="flex h-full flex-col items-center justify-center bg-background">
          <div className="text-center">
            <div className="mb-4 text-6xl">💬</div>
            <h2 className="text-xl font-semibold text-foreground">
              Select a conversation
            </h2>
            <p className="text-muted-foreground">
              Choose a contact to start messaging
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-background w-full ">
      {/* Header */}
      <ChatHeader selectedUser={selectedUser} />

      {/* Messages */}
      <MessageList messages={messages} />

      {/* Input */}
      <div className="border-t border-border bg-card p-4 relative">
        {isTyping && (
          <TypingIndicator
            userName={selectedUser?.name || ""}
            className="bg-card -top-4 left-4 absolute"
          />
        )}
        <MessageInput
          replyTo={replyTo}
          selectedUserId={selectedUser?.id}
          replyToSenderName={
            replyTo
              ? replyTo.senderId === currentUser.id
                ? "yourself"
                : selectedUser?.name
              : undefined
          }
          onCancelReply={() => setReplyTo(null)}
          onSend={handleSend}
        />
      </div>
    </div>
  );
}
