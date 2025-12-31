"use client";

import { ChatArea } from "./_components/chat-area";
import Sidebar from "./_components/sidebar";
import { ChatProvider } from "./_shared/chat-provider";

export default function HomePage() {
  return (
    <main className="flex h-screen w-full overflow-hidden bg-background">
      <ChatProvider>
        <Sidebar />
        <ChatArea />
      </ChatProvider>
    </main>
  );
}
