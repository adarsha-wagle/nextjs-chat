import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import { conversations as initialConversations } from "../_shared/data";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";

import { MessageInput } from "./message-input";
import ChatHeader from "./chat-header";
import { IConversation, IMessage } from "../_shared/chat-type";
import { currentUser } from "../_shared/data";
import { useChatContext } from "../_shared/chat-provider";
import MessageList from "./message-list";

export function ChatArea() {
  const bottomRef = useRef<HTMLDivElement>(null);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const [replyTo, setReplyTo] = useState<IMessage | null>(null);
  const { selectedUser: participant } = useChatContext();

  const [conversations, setConversations] =
    useState<IConversation[]>(initialConversations);

  const selectedUserId = participant?.id;

  const selectedConversation =
    conversations.find((c) => c.participantId === selectedUserId) || null;

  const handleSendMessage = useCallback(
    (content: string, replyTo?: IMessage) => {
      if (!selectedUserId) return;

      const newMessage: IMessage = {
        id: `msg-${Date.now()}`,
        senderId: currentUser.id,
        content,
        timestamp: new Date(),
        isRead: false,
        isDelivered: true,
        reactions: [],
        replyTo: replyTo
          ? {
              id: replyTo.id,
              content: replyTo.content,
              senderName:
                replyTo.senderId === currentUser.id
                  ? "You"
                  : participant?.name || "User",
            }
          : undefined,
      };

      setConversations((prev) => {
        const existingConv = prev.find(
          (c) => c.participantId === selectedUserId
        );
        if (existingConv) {
          return prev.map((conv) =>
            conv.participantId === selectedUserId
              ? { ...conv, messages: [...conv.messages, newMessage] }
              : conv
          );
        } else {
          return [
            ...prev,
            {
              id: `conv-${Date.now()}`,
              participantId: selectedUserId,
              messages: [newMessage],
              unreadCount: 0,
            },
          ];
        }
      });

      // Simulate read receipt after 2 seconds
      setTimeout(() => {
        setConversations((prev) =>
          prev.map((conv) =>
            conv.participantId === selectedUserId
              ? {
                  ...conv,
                  messages: conv.messages.map((m) =>
                    m.id === newMessage.id ? { ...m, isRead: true } : m
                  ),
                }
              : conv
          )
        );
      }, 2000);
    },
    [selectedUserId, participant]
  );

  // Simulate typing indicator
  useEffect(() => {
    if (participant?.status === "online" && selectedConversation) {
      const timeout = setTimeout(() => {
        // setIsTyping(true);
        // setTimeout(() => setIsTyping(false), 3000);
      }, 5000);
      return () => clearTimeout(timeout);
    }
  }, [participant, selectedConversation]);

  // Auto scroll to bottom on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [selectedConversation?.messages.length]);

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
    handleSendMessage(content, replyTo || undefined);
    setReplyTo(null);
  };

  // Group messages by sender and time (within 5 minutes)

  if (!participant) {
    return (
      <div
        className={cn(
          "flex-1 min-w-0",
          selectedUserId && "md:border-l md:border-border"
        )}
      >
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

  console.info("Chat Area re-rendered");

  return (
    <div className="flex h-full flex-col bg-background w-full">
      {/* Header */}
      <ChatHeader participant={participant} />

      {/* Messages */}
      <ScrollArea
        className="flex-1 relative h-[80vh]"
        onScrollCapture={handleScroll}
      >
        <MessageList />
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
              : participant?.name
            : undefined
        }
        onCancelReply={() => setReplyTo(null)}
        onSend={handleSend}
      />
    </div>
  );
}
