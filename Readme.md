# 🖥️ Chat App Backend (Socket.IO + Express)

This project is a real-time web chat application where multiple users can join rooms, send and receive messages instantly, see online/offline status, react to messages, and view message history with pagination.

---

## 🧠 What it is

A real-time chat server built with **Node.js**, **Express**, and **Socket.IO**, written in **TypeScript**.

### Supported Features

- Private 1-to-1 DMs
- Typing indicators
- Message reactions
- Read receipts
- Online / offline presence

---

## 🧰 Tech Stack

- Node.js
- Express.js
- Socket.IO
- TypeScript
- In-memory storage

---

## 🧩 How it is used

### Setup and Run

```bash
cd server
npm install
npm run dev
Server Runs On
arduino
Copy code
http://localhost:5000
🔌 Socket Events
User Events
Event	Description
user:join	User joins chat
user:joined	Server confirms join
user:status	Online/offline updates

Messaging Events
Event	Description
message:send	Send message
message:sent	Ack to sender
message:received	Broadcast to room
message:read	Single message read
messages:readAll	Mark room as read

Typing Indicators
Event	Description
typing:start	User starts typing
typing:stop	User stops typing
typing:update	Broadcast typing state

Reactions
Event	Description
message:reaction	Add / remove emoji
message:reactionUpdated	Broadcast update

🌐 Chat App Frontend
Frontend for a real-time chat application built with Next.js (App Router) and Socket.IO Client.

The UI connects to the backend server and supports public chat, private DMs, message reactions, typing indicators, read receipts, and live contact updates.

🧰 Tech Stack
Next.js (App Router)

React + TypeScript

Socket.IO Client

React Query

Tailwind CSS

shadcn/ui

Lucide Icons

🚀 Running the Frontend
bash
Copy code
npm install
npm run dev
App Runs On
arduino
Copy code
http://localhost:3000
🔄 Message Flow
User types a message

Message is added optimistically with status: sending

message:send is emitted with a temporary ID

Server responds with message:sent

Message status updates to sent

Other users receive message:received

📨 Message Features
Each message supports:

Sender information

Timestamp

Read receipts

Emoji reactions

Optimistic UI updates

Room-based delivery

📜 Message History
Paginated message loading

REST-based fetching

Infinite scroll support

markdown
Copy code

```
