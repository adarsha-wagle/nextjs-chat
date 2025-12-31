import {
  useQuery,
  useMutation,
  useQueryClient,
  QueryClient,
} from "@tanstack/react-query";
import { IMessage, IConversation, IUser } from "../_shared/chat-type";
import { useChatContext } from "../_shared/chat-provider";

// Query Keys
export const chatKeys = {
  all: ["chat"] as const,
  conversations: () => [...chatKeys.all, "conversations"] as const,
  conversation: (participantId: string) =>
    [...chatKeys.conversations(), participantId] as const,
  messages: (participantId: string) =>
    [...chatKeys.conversation(participantId), "messages"] as const,
  onlineUsers: () => [...chatKeys.all, "onlineUsers"] as const,
};

// Types
interface SendMessageData {
  content: string;
  receiverId: string;
  replyTo?: IMessage["replyTo"];
}

interface OptimisticMessage extends IMessage {
  tempId: string;
  status: "sending" | "sent" | "failed";
}

// Custom hook for chat queries
export const useChatQuery = () => {
  const queryClient = useQueryClient();

  const { socketState } = useChatContext();

  // Get conversation messages
  const useConversationMessages = (participantId: string | undefined) => {
    return useQuery({
      queryKey: chatKeys.messages(participantId || ""),
      queryFn: async () => {
        const conversations =
          queryClient.getQueryData<IConversation[]>(chatKeys.conversations()) ||
          [];
        const conversation = conversations.find(
          (c) => c.participantId === participantId
        );
        return conversation?.messages || [];
      },
      enabled: !!participantId,
      staleTime: Infinity, // Messages don't go stale
    });
  };

  // Get all conversations
  const useConversations = (initialData: IConversation[] = []) => {
    return useQuery({
      queryKey: chatKeys.conversations(),
      queryFn: async () => initialData,
      initialData,
      staleTime: Infinity,
    });
  };

  // Send message mutation with optimistic update
  const useSendMessage = (currentUserId: string, participantId: string) => {
    return useMutation({
      mutationFn: async (data: SendMessageData) => {
        const tempId = `temp-${Date.now()}-${Math.random()}`;
        const optimisticMessage: OptimisticMessage = {
          id: tempId,
          tempId,
          senderId: currentUserId,
          receiverId: data.receiverId,
          content: data.content,
          timestamp: new Date().toISOString(),
          isRead: false,
          isDelivered: false,
          reactions: [],
          roomId: "general",
          replyTo: data.replyTo,
          status: "sending",
        };

        // Emit via Socket.io
        socketState?.emit("message:send", {
          msg: optimisticMessage,
          tempId,
        });

        return { optimisticMessage, tempId };
      },
      onMutate: async (data) => {
        // Cancel outgoing refetches
        await queryClient.cancelQueries({
          queryKey: chatKeys.messages(participantId),
        });

        // Snapshot previous value
        const previousMessages = queryClient.getQueryData<IMessage[]>(
          chatKeys.messages(participantId)
        );

        // Create optimistic message
        const tempId = `temp-${Date.now()}-${Math.random()}`;
        const optimisticMessage: OptimisticMessage = {
          id: tempId,
          tempId,
          senderId: currentUserId,
          receiverId: data.receiverId,
          content: data.content,
          timestamp: new Date().toISOString(),
          isRead: false,
          isDelivered: false,
          reactions: [],
          roomId: "general",
          replyTo: data.replyTo,
          status: "sending",
        };

        // Optimistically update cache
        queryClient.setQueryData<IMessage[]>(
          chatKeys.messages(participantId),
          (old = []) => [...old, optimisticMessage]
        );

        // Update conversations cache
        queryClient.setQueryData<IConversation[]>(
          chatKeys.conversations(),
          (old = []) => {
            const existingConv = old.find(
              (c) => c.participantId === participantId
            );
            if (existingConv) {
              return old.map((conv) =>
                conv.participantId === participantId
                  ? { ...conv, messages: [...conv.messages, optimisticMessage] }
                  : conv
              );
            }
            return [
              ...old,
              {
                id: `conv-${Date.now()}`,
                participantId,
                messages: [optimisticMessage],
                unreadCount: 0,
              },
            ];
          }
        );

        return { previousMessages, tempId };
      },
      onError: (err, variables, context) => {
        // Rollback on error
        if (context?.previousMessages) {
          queryClient.setQueryData(
            chatKeys.messages(participantId),
            context.previousMessages
          );
        }
        console.error("Failed to send message:", err);
      },
    });
  };

  // Update message status mutation
  const useUpdateMessageStatus = (participantId: string) => {
    return useMutation({
      mutationFn: async ({
        tempId,
        serverId,
        status,
      }: {
        tempId: string;
        serverId: string;
        status: "sent" | "failed";
      }) => {
        return { tempId, serverId, status };
      },
      onMutate: async ({ tempId, serverId, status }) => {
        await queryClient.cancelQueries({
          queryKey: chatKeys.messages(participantId),
        });

        queryClient.setQueryData<IMessage[]>(
          chatKeys.messages(participantId),
          (old = []) =>
            old.map((msg) => {
              const optMsg = msg as OptimisticMessage;
              if (optMsg.tempId === tempId) {
                return {
                  ...msg,
                  id: serverId,
                  status,
                  isDelivered: status === "sent",
                };
              }
              return msg;
            })
        );

        // Update in conversations cache too
        queryClient.setQueryData<IConversation[]>(
          chatKeys.conversations(),
          (old = []) =>
            old.map((conv) =>
              conv.participantId === participantId
                ? {
                    ...conv,
                    messages: conv.messages.map((msg) => {
                      const optMsg = msg as OptimisticMessage;
                      if (optMsg.tempId === tempId) {
                        return {
                          ...msg,
                          id: serverId,
                          status,
                          isDelivered: status === "sent",
                        };
                      }
                      return msg;
                    }),
                  }
                : conv
            )
        );
      },
    });
  };

  // Add received message mutation
  const useAddReceivedMessage = () => {
    return useMutation({
      mutationFn: async (message: IMessage) => message,
      onSuccess: (message) => {
        // Determine which conversation this belongs to
        const participantId = message.senderId;

        // Add to messages cache
        queryClient.setQueryData<IMessage[]>(
          chatKeys.messages(participantId),
          (old = []) => {
            // Check if message already exists
            if (old.some((m) => m.id === message.id)) {
              return old;
            }
            return [...old, message];
          }
        );

        // Update conversations cache
        queryClient.setQueryData<IConversation[]>(
          chatKeys.conversations(),
          (old = []) => {
            const existingConv = old.find(
              (c) => c.participantId === participantId
            );
            if (existingConv) {
              return old.map((conv) =>
                conv.participantId === participantId
                  ? {
                      ...conv,
                      messages: [
                        ...conv.messages.filter((m) => m.id !== message.id),
                        message,
                      ],
                      unreadCount: conv.unreadCount + 1,
                    }
                  : conv
              );
            }
            return [
              ...old,
              {
                id: `conv-${Date.now()}`,
                participantId,
                messages: [message],
                unreadCount: 1,
              },
            ];
          }
        );
      },
    });
  };

  // React to message mutation
  const useReactToMessage = (participantId: string, currentUserId: string) => {
    return useMutation({
      mutationFn: async ({
        messageId,
        emoji,
      }: {
        messageId: string;
        emoji: string;
      }) => {
        return { messageId, emoji };
      },
      onMutate: async ({ messageId, emoji }) => {
        await queryClient.cancelQueries({
          queryKey: chatKeys.messages(participantId),
        });

        const previousMessages = queryClient.getQueryData<IMessage[]>(
          chatKeys.messages(participantId)
        );

        queryClient.setQueryData<IMessage[]>(
          chatKeys.messages(participantId),
          (old = []) =>
            old.map((msg) => {
              if (msg.id !== messageId) return msg;

              const existingReaction = msg.reactions.find(
                (r) => r.userId === currentUserId && r.emoji === emoji
              );

              if (existingReaction) {
                // Remove reaction
                return {
                  ...msg,
                  reactions: msg.reactions.filter(
                    (r) => !(r.userId === currentUserId && r.emoji === emoji)
                  ),
                };
              } else {
                // Add reaction
                return {
                  ...msg,
                  reactions: [
                    ...msg.reactions,
                    { emoji, userId: currentUserId, userName: "You" },
                  ],
                };
              }
            })
        );

        return { previousMessages };
      },
      onError: (err, variables, context) => {
        if (context?.previousMessages) {
          queryClient.setQueryData(
            chatKeys.messages(participantId),
            context.previousMessages
          );
        }
      },
    });
  };

  return {
    useConversationMessages,
    useConversations,
    useSendMessage,
    useUpdateMessageStatus,
    useAddReceivedMessage,
    useReactToMessage,
  };
};
