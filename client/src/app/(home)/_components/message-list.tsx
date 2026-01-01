import { useCallback, useEffect, useRef, useState } from "react";
import { cn, getLocalTime } from "@/lib/utils";
import { useInView } from "react-intersection-observer";

import { MessageBubble } from "./message-bubble";
import { IMessage } from "../_shared/chat-type";
import { useChatContext } from "../_shared/chat-provider";
import { useChatQuery } from "../_hooks/use-chat-query";
import { Button } from "@/components/ui/button";
import { ArrowDown, Loader2 } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";

type TMessageListProps = {
  messages: IMessage[];
  isLoading?: boolean;
  hasMore?: boolean;
  isFetchingMore?: boolean;
  onLoadMore?: () => void;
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

function MessageList({
  messages,
  isLoading,
  hasMore,
  isFetchingMore,
  onLoadMore,
}: TMessageListProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const [showScrollButton, setShowScrollButton] = useState<boolean>(false);
  const previousScrollHeight = useRef(0);
  const isInitialLoad = useRef(true);
  const lastMessageCount = useRef(0);

  const { selectedUser, currentUser } = useChatContext();
  const chatQuery = useChatQuery();

  const reactToMessageMutation = chatQuery.useReactToMessage(
    selectedUser?.id || "",
    currentUser.id
  );

  // Use react-intersection-observer for infinite scroll
  const { ref: topSentinelRef } = useInView({
    threshold: 0,
    rootMargin: "100px",
    onChange: (inView) => {
      if (inView && hasMore && !isFetchingMore && onLoadMore) {
        const scrollContainer = scrollAreaRef.current?.querySelector(
          "[data-radix-scroll-area-viewport]"
        ) as HTMLElement;

        if (scrollContainer && !isInitialLoad.current) {
          // Only trigger if we're actually near the top
          const isNearTop = scrollContainer.scrollTop < 200;
          console.log("is near top", isNearTop);
          if (isNearTop) {
            previousScrollHeight.current = scrollContainer.scrollHeight;
            onLoadMore();
          }
        }
      }
    },
  });

  const handleReact = useCallback(
    (messageId: string, emoji: string) => {
      reactToMessageMutation.mutate({ messageId, emoji });
    },
    [reactToMessageMutation]
  );

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    bottomRef.current?.scrollIntoView({ behavior });
  }, []);

  // Auto-scroll to bottom on first load or when new messages arrive
  useEffect(() => {
    if (messages.length === 0) return;

    // Initial load - scroll instantly to bottom
    if (isInitialLoad.current) {
      setTimeout(() => {
        scrollToBottom("smooth");
        isInitialLoad.current = false;
      }, 100);
      lastMessageCount.current = messages.length;
      return;
    }

    // New message arrived - only scroll if user is near bottom
    if (messages.length > lastMessageCount.current) {
      const scrollContainer = scrollAreaRef.current?.querySelector(
        "[data-radix-scroll-area-viewport]"
      );

      console.log("scroll container", scrollContainer);

      if (scrollContainer) {
        const isNearBottom =
          scrollContainer.scrollHeight -
            scrollContainer.scrollTop -
            scrollContainer.clientHeight <
          200;

        // If user is near bottom, scroll to new message
        if (isNearBottom) {
          setTimeout(() => scrollToBottom("smooth"), 100);
        }
      }

      lastMessageCount.current = messages.length;
    }
  }, [messages.length, scrollToBottom]);

  // Maintain scroll position after loading more messages
  useEffect(() => {
    if (!isFetchingMore) return;

    const scrollContainer = scrollAreaRef.current?.querySelector(
      "[data-radix-scroll-area-viewport]"
    );
    if (!scrollContainer) return;

    // Use requestAnimationFrame to ensure DOM has updated
    requestAnimationFrame(() => {
      const currentScrollHeight = scrollContainer.scrollHeight;
      const heightDifference =
        currentScrollHeight - previousScrollHeight.current;
      console.log("height difference", heightDifference);
      if (heightDifference > 0) {
        scrollContainer.scrollTop += heightDifference;
      }
    });
  }, [isFetchingMore, messages.length]);

  const groupMessages = (messages: IMessage[]) => {
    const groups: { date: string; messages: IMessage[] }[] = [];
    let currentDate = "";

    const sortedMessages = [...messages].sort(
      (a, b) =>
        new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );

    sortedMessages.forEach((message) => {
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
      target.scrollHeight - target.scrollTop - target.clientHeight < 600;

    setShowScrollButton(!isNearBottom);
  };

  const messageGroups = groupMessages(messages);

  if (isLoading && messages.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (messages.length === 0 && !isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="text-4xl mb-4">💬</div>
          <p className="text-muted-foreground">
            No messages yet. Start the conversation!
          </p>
        </div>
      </div>
    );
  }

  return (
    <ScrollArea
      ref={scrollAreaRef}
      className="flex-1 relative h-[80vh]"
      onScrollCapture={handleScroll}
    >
      <div className="py-4">
        <div ref={topSentinelRef} className="h-1">
          {isFetchingMore && (
            <div className="flex justify-center py-4">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          )}
        </div>

        {hasMore && !isFetchingMore && messages.length > 0 && (
          <div className="flex justify-center py-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={onLoadMore}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              Load older messages
            </Button>
          </div>
        )}

        {messageGroups.map((group, groupIndex) => (
          <div key={`${group.date}-${groupIndex}`}>
            <div className="flex items-center justify-center py-4">
              <span className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
                {group.date}
              </span>
            </div>

            <div className="space-y-3 px-4">
              {group.messages.map((message, messageIndex) => (
                <div
                  key={`${message.id}-${messageIndex}`}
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
                    receiverId={selectedUser?.id || ""}
                    receieverAvatar={selectedUser?.avatar || ""}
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
            className="fixed bottom-24 right-8 h-10 w-10 rounded-full shadow-lg z-50"
            onClick={() => scrollToBottom("smooth")}
          >
            <ArrowDown className="h-5 w-5" />
          </Button>
        )}

        <div ref={bottomRef} />
      </div>
    </ScrollArea>
  );
}

export default MessageList;
