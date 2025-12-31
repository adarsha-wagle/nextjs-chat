import { useCallback, useRef, useState } from "react";
import { conversations as initialConversations } from "../_shared/data";
import { cn } from "@/lib/utils";

import { MessageBubble } from "./message-bubble";
import { TypingIndicator } from "./typing-indicator";
import { IConversation, IMessage } from "../_shared/chat-type";
import { currentUser } from "../_shared/data";
import { useChatContext } from "../_shared/chat-provider";

//  if there is no conversation or it is first time then show some message to send message

function MessageList() {
  const bottomRef = useRef<HTMLDivElement>(null);

  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const [replyTo, setReplyTo] = useState<IMessage | null>(null);
  const [isTyping, setIsTyping] = useState(false);

  const { selectedUser: participant } = useChatContext();

  const [conversations, setConversations] =
    useState<IConversation[]>(initialConversations);

  const selectedUserId = participant?.id;

  const selectedConversation =
    conversations.find((c) => c.participantId === selectedUserId) || null;

  const handleReact = useCallback(
    (messageId: string, emoji: string) => {
      if (!selectedUserId) return;

      setConversations((prev) =>
        prev.map((conv) =>
          conv.participantId === selectedUserId
            ? {
                ...conv,
                messages: conv.messages.map((m) => {
                  if (m.id !== messageId) return m;

                  const existingReaction = m.reactions.find(
                    (r) => r.userId === currentUser.id && r.emoji === emoji
                  );

                  if (existingReaction) {
                    // Remove reaction
                    return {
                      ...m,
                      reactions: m.reactions.filter(
                        (r) =>
                          !(r.userId === currentUser.id && r.emoji === emoji)
                      ),
                    };
                  } else {
                    // Add reaction
                    return {
                      ...m,
                      reactions: [
                        ...m.reactions,
                        {
                          emoji,
                          userId: currentUser.id,
                          userName: currentUser.name,
                        },
                      ],
                    };
                  }
                }),
              }
            : conv
        )
      );
    },
    [selectedUserId]
  );

  const handleReply = (message: IMessage) => {
    setReplyTo(message);
  };

  const shouldShowAvatar = (messages: IMessage[], index: number) => {
    if (index === 0) return true;
    const current = messages[index];
    const previous = messages[index - 1];
    if (current.senderId !== previous.senderId) return true;
    const timeDiff = current.timestamp.getTime() - previous.timestamp.getTime();
    return timeDiff > 5 * 60 * 1000; // 5 minutes
  };
  const groupMessages = (messages: IMessage[]) => {
    const groups: { date: string; messages: IMessage[] }[] = [];
    let currentDate = "";

    messages.forEach((message) => {
      const messageDate = message.timestamp.toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
      });

      if (messageDate !== currentDate) {
        currentDate = messageDate;
        groups.push({ date: messageDate, messages: [message] });
      } else {
        groups[groups.length - 1].messages.push(message);
      }
    });

    return groups;
  };

  const messageGroups = groupMessages(selectedConversation?.messages || []);

  return (
    <div ref={scrollAreaRef} className="py-4">
      {messageGroups.map((group, groupIndex) => (
        <div key={groupIndex}>
          {/* Date separator */}
          <div className="flex items-center justify-center py-4">
            <span className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
              {group.date}
            </span>
          </div>

          {/* Messages in group */}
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
                      : participant?.name || ""
                  }
                  senderAvatar={
                    message.senderId === currentUser.id
                      ? currentUser.avatar
                      : participant?.avatar || ""
                  }
                  onReply={handleReply}
                  onReact={handleReact}
                />
              </div>
            ))}
          </div>
        </div>
      ))}

      {isTyping && <TypingIndicator userName={participant?.name || ""} />}
      <div ref={bottomRef} />
    </div>
  );
}

export default MessageList;
