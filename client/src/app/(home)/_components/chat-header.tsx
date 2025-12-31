import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { AvatarFallback, AvatarImage } from "@radix-ui/react-avatar";
import { Menu } from "lucide-react";
import { IUser } from "../_shared/chat-type";
import { useChatContext } from "../_shared/chat-provider";

type TChatHeaderProps = {
  participant: IUser;
};

function ChatHeader({ participant }: TChatHeaderProps) {
  const { setIsSidebarOpen, isSidebarOpen } = useChatContext();

  const toggleSidebar = () => {
    setIsSidebarOpen(!isSidebarOpen);
  };

  return (
    <div className="flex items-center gap-3 border-b border-border px-4 py-3">
      {/* Sidebar Toggle Button */}
      <Button
        variant="ghost"
        size="icon"
        className="shrink-0 "
        onClick={toggleSidebar}
      >
        <Menu className="h-5 w-5" />
      </Button>
      <Avatar className="h-10 w-10">
        <AvatarImage src={participant.avatar} alt={participant.name} />
        <AvatarFallback>{participant.name.charAt(0)}</AvatarFallback>
      </Avatar>
      <div className="flex-1 min-w-0">
        <h2 className="font-semibold text-foreground truncate">
          {participant.name}
        </h2>
        <p className="text-sm text-muted-foreground">
          {participant.status === "online"
            ? "Online"
            : participant.status === "away"
            ? "Away"
            : `Last seen ${participant.lastSeen}`}
        </p>
      </div>
    </div>
  );
}

export default ChatHeader;
