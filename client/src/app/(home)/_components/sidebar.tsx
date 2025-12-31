"use client";

import { useCallback, useEffect, useState } from "react";

import { conversations as initialConversations } from "../_shared/data";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { UserList } from "./user-list";
import { Button } from "@/components/ui/button";
import { Menu } from "lucide-react";
import { IUser } from "../_shared/chat-type";
import { useChatContext } from "../_shared/chat-provider";
import { useIsMobile } from "@/hooks/use-is-mobile";
import { useLocalStorage } from "@/hooks/use-localstorage";

function Sidebar() {
  const {
    isSidebarOpen,
    setIsSidebarOpen,
    setSelectedUser,
    selectedUser,
    socketState,
    currentUser,
  } = useChatContext();
  const isMobile = useIsMobile();
  const [users, setUsers] = useState<IUser[]>([]);
  const { setItem } = useLocalStorage("userInfo");

  // const [conversations, setConversations] =
  //   useState<IConversation[]>(initialConversations);

  const handleSelectUser = useCallback((user: IUser) => {
    setSelectedUser(user);

    setIsSidebarOpen(false);

    // todo Mark messages as read
    // setConversations((prev) =>
    //   prev.map((conv) =>
    //     conv.participantId === user.id
    //       ? {
    //           ...conv,
    //           unreadCount: 0,
    //           messages: conv.messages.map((m) => ({ ...m, isRead: true })),
    //         }
    //       : conv
    //   )
    // );
  }, []);

  console.warn("sidebar re-rendered");

  useEffect(() => {
    if (!socketState) return;
    socketState.on("user:online", (data) => {
      setUsers(data.onlineUsers);
    });
    socketState.on("user:joined", (data) => {
      setUsers(data.onlineUsers);
      setItem(data.user);
      // setCurrentUser(data.user);
    });
    return () => {
      socketState.off("user:online");
      socketState.off("user:joined");
    };
  }, [socketState]);

  const sidebar = (
    <UserList
      users={users}
      currentUserId={currentUser.id}
      conversations={initialConversations}
      selectedUserId={selectedUser?.id || ""}
      onSelectUser={handleSelectUser}
    />
  );

  return (
    <div>
      {/* Toggle Button For mobile */}
      <Button
        variant="ghost"
        size="icon"
        className="absolute left-4 top-4 md:hidden"
        onClick={() => setIsSidebarOpen(!isSidebarOpen)}
      >
        <Menu className="h-5 w-5" />
      </Button>
      {/* Desktop User List */}
      {!isMobile && !isSidebarOpen && (
        <div className="w-72 md:block hidden shrink-0 lg:w-80 transition-transform duration-300 ease-in-out transform translate-x-0">
          {sidebar}
        </div>
      )}

      {/* Mobile User List */}
      <Sheet
        open={isSidebarOpen && isMobile}
        onOpenChange={setIsSidebarOpen}
        aria-describedby="Online Users"
      >
        <SheetContent side="left" className="w-80 p-0 block">
          <SheetTitle className="hidden" aria-label="Select user">
            Select user
          </SheetTitle>
          {sidebar}
        </SheetContent>
      </Sheet>
    </div>
  );
}

export default Sidebar;
