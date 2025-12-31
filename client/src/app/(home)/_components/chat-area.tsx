import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";

import { MessageInput } from "./message-input";
import ChatHeader from "./chat-header";
import { IMessage } from "../_shared/chat-type";
import { currentUser } from "../_shared/data";
import { useChatContext } from "../_shared/chat-provider";
import MessageList from "./message-list";
import { useChatQuery } from "../_hooks/use-chat-query";
// import { useSocketIO } from "../_shared/use-SocketIo";

export function ChatArea() {
  const bottomRef = useRef<HTMLDivElement>(null);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const [replyTo, setReplyTo] = useState<IMessage | null>(null);
  const { selectedUser, socketState } = useChatContext();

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

  // Listen form message sent confirmation
  useEffect(() => {
    if (!socketState) return;
    socketState.on("message:sent", (data) => {
      console.log("message sent", data);
    });
    return () => {
      socketState?.off("message:sent");
    };
  }, [socketState]);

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

  // Auto scroll to bottom on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const target = e.target as HTMLDivElement;
    const isNearBottom =
      target.scrollHeight - target.scrollTop - target.clientHeight < 100;
    setShowScrollButton(!isNearBottom);
  };

  const scrollToBottom = () => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const handleSend = (content: string) => {
    if (!selectedUser?.id) return;
    sendMessageMutation.mutate({
      content,
      receiverId: selectedUser?.id,
      replyTo: undefined,
    });
    setReplyTo(null);
  };

  // Group messages by sender and time (within 5 minutes)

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
    <div className="flex h-full flex-col bg-background w-full">
      {/* Header */}
      <ChatHeader selectedUser={selectedUser} />

      {/* Messages */}
      <ScrollArea
        className="flex-1 relative h-[80vh]"
        onScrollCapture={handleScroll}
      >
        <MessageList messages={messages} />

        {/* Scroll to bottom button */}
        {showScrollButton && (
          <Button
            variant="secondary"
            size="icon"
            className="absolute bottom-4 right-4 h-10 w-10 rounded-full shadow-lg animate-fade-in"
            onClick={scrollToBottom}
          >
            <ArrowDown className="h-5 w-5" />
          </Button>
        )}
      </ScrollArea>

      {/* Input */}
      <MessageInput
        replyTo={replyTo}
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
  );
}
