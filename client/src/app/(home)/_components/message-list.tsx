import { useCallback, useEffect, useRef, useState } from "react";
import { conversations as initialConversations } from "../_shared/data";
import { cn, getLocalTime } from "@/lib/utils";

import { MessageBubble } from "./message-bubble";
import { TypingIndicator } from "./typing-indicator";
import { IConversation, IMessage } from "../_shared/chat-type";
import { currentUser } from "../_shared/data";
import { useChatContext } from "../_shared/chat-provider";
import { useChatQuery } from "../_hooks/use-chat-query";
import { Button } from "@/components/ui/button";
import { ArrowDown } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";

//  if there is no conversation or it is first time then show some message to send message

type TMessageListProps = {
  messages: IMessage[];
};

function MessageList({ messages }: TMessageListProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const [replyTo, setReplyTo] = useState<IMessage | null>(null);
  const [isTyping, setIsTyping] = useState<boolean>(false);
  const [showScrollButton, setShowScrollButton] = useState<boolean>(false);

  const { selectedUser } = useChatContext();
  const chatQuery = useChatQuery();

  const reactToMessageMutation = chatQuery.useReactToMessage(
    selectedUser?.id || "",
    currentUser.id
  );

  const handleReact = useCallback(
    (messageId: string, emoji: string) => {
      reactToMessageMutation.mutate({ messageId, emoji });
    },
    [reactToMessageMutation]
  );

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages.length]);

  const handleReply = (message: IMessage) => {
    setReplyTo(message);
  };

  const shouldShowAvatar = (messages: IMessage[], index: number) => {
    if (index === 0) return true;
    const current = messages[index];
    const previous = messages[index - 1];
    if (current.senderId !== previous.senderId) return true;
    const timeDiff =
      new Date(current.timestamp).getTime() -
      new Date(previous.timestamp).getTime();
    return timeDiff > 5 * 60 * 1000;
  };

  const groupMessages = (messages: IMessage[]) => {
    const groups: { date: string; messages: IMessage[] }[] = [];
    let currentDate = "";

    messages.forEach((message) => {
      const messageDate = getLocalTime(message.timestamp);

      if (messageDate !== currentDate) {
        currentDate = messageDate;
        groups.push({ date: messageDate, messages: [message] });
      } else {
        groups[groups.length - 1].messages.push(message);
      }
    });

    return groups;
  };

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const target = e.target as HTMLDivElement;
    const isNearBottom =
      target.scrollHeight - target.scrollTop - target.clientHeight < 100;
    setShowScrollButton(!isNearBottom);
  };

  const messageGroups = groupMessages(messages);

  return (
    <ScrollArea
      className="flex-1 relative h-[80vh]"
      onScrollCapture={handleScroll}
    >
      <div ref={scrollAreaRef} className="py-4">
        {messageGroups.map((group, groupIndex) => (
          <div key={groupIndex}>
            <div className="flex items-center justify-center py-4">
              <span className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
                {group.date}
              </span>
            </div>

            <div className="space-y-3">
              {group.messages.map((message, messageIndex) => (
                <div
                  key={message.id}
                  className={cn(
                    "animate-fade-in",
                    Object.keys(
                      message.reactions.reduce((acc, r) => {
                        acc[r.emoji] = true;
                        return acc;
                      }, {} as Record<string, boolean>)
                    ).length > 0 && "mb-4"
                  )}
                >
                  <MessageBubble
                    message={message}
                    isOwn={message.senderId === currentUser.id}
                    showAvatar={shouldShowAvatar(group.messages, messageIndex)}
                    senderName={
                      message.senderId === currentUser.id
                        ? "You"
                        : selectedUser?.name || ""
                    }
                    senderAvatar={
                      message.senderId === currentUser.id
                        ? currentUser.avatar
                        : selectedUser?.avatar || ""
                    }
                    onReply={handleReply}
                    onReact={handleReact}
                  />
                </div>
              ))}
            </div>
          </div>
        ))}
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
        {isTyping && <TypingIndicator userName={selectedUser?.name || ""} />}
        <div ref={bottomRef} />
      </div>
    </ScrollArea>
  );
}

export default MessageList;
