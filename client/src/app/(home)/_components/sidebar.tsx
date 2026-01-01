"use client";

import { useCallback, useEffect, useState } from "react";
import { Menu } from "lucide-react";

import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-is-mobile";
import { useLocalStorage } from "@/hooks/use-localstorage";
import { UserList } from "./user-list";
import { IUser } from "../_shared/chat-type";
import { useChatContext } from "../_shared/chat-provider";

function Sidebar() {
  const {
    isSidebarOpen,
    setIsSidebarOpen,
    setSelectedUser,
    selectedUser,
    socketState,
    currentUser,
    setCurrentUser,
  } = useChatContext();
  const isMobile = useIsMobile();
  const [users, setUsers] = useState<IUser[]>([]);
  const { setItem } = useLocalStorage("userInfo");

  const handleSelectUser = useCallback(
    (user: IUser) => {
      setSelectedUser(user);
      setIsSidebarOpen(false);
      if (socketState) {
        socketState.emit("room:active", {
          roomId: [currentUser.id, user.id].sort().join("-"),
        });
      }
    },
    [socketState, currentUser.id]
  );

  useEffect(() => {
    if (!socketState) return;
    socketState.on("contacts:update", (data) => {
      console.log("contacts updated", data);
      setUsers(data.contacts);
    });
    socketState.on("user:joined", (data) => {
      setUsers(data.contacts);
      // update local storage
      setItem(data.user);
      // update current user
      setCurrentUser(data.user);
    });
    return () => {
      socketState.off("contacts:update");
      socketState.off("user:joined");
    };
  }, [socketState]);

  const sidebar = (
    <UserList
      users={users || []}
      currentUserId={currentUser.id}
      selectedUserId={selectedUser?.id || ""}
      onSelectUser={handleSelectUser}
    />
  );

  console.log("Sidebar Re-rendered", users);

  return (
    <div>
      {/* Toggle Button For mobile */}
      {isMobile && !selectedUser && (
        <Button
          variant="ghost"
          size="icon"
          className="absolute left-4 top-4 block md:hidden"
          onClick={() => setIsSidebarOpen(!isSidebarOpen)}
        >
          <Menu className="size-5" />
        </Button>
      )}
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
          <SheetTitle className="hidden" aria-label="All Users">
            All Users
          </SheetTitle>
          {sidebar}
        </SheetContent>
      </Sheet>
    </div>
  );
}

export default Sidebar;
