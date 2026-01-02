# Nextjs Chat

This project is a real-time web chat application where multiple users can join rooms, send and receive messages instantly, see online/offline status, react to messages,view message history with pagination also supports message queues

---

## Backend (Socket.IO + Express)

A real-time chat server built with **Node.js**, **Express**, and **Socket.IO**. In memory storage

## Tech Stack

- Node.js
- Express.js
- Socket.IO
- TypeScript
- In-memory storage

---

## 🧩 How it is used

### Setup and Run

- cd server
- npm install
- npm run dev

### Setup and Run

- http://localhost:5000

### Socket Events

User Events
Event Description
user:join User joins chat
user:joined Server confirms join

Messaging Events
Event Description
message:send - Send message
message:sent - Ack to sender
message:received - Broadcast to room
message:read - Single message read
messages:readAll - Mark all messages as read

Typing Indicators
Event Description
typing:start User starts typing
typing:stop User stops typing
typing:update Broadcast typing state

Reactions
Event Description
message:reaction Add / remove emoji
message:reactionUpdated Broadcast update

## Frontend (Socket.IO + Express)

Frontend for a real-time chat application built with Next.js (App Router) and Socket.IO Client.

The UI connects to the backend server and supports private DMs, message reactions, typing indicators, read receipts, live contact update, message queues.

🧰 Tech Stack
Next.js (App Router)

React + TypeScript

Socket.IO Client

React Query

Tailwind CSS

### Setup and Run

cd client
npm install
npm run dev

### App runs on

http://localhost:3000

## App Flow

User sends his info if there else server generates random info and sends back to user and the user info is saved to localstorage for future use

User can message to anyone that is shown in contact

Message is added optimistically with status: sending

Message:send is emitted with a temporary ID

Server responds with message:sent

Message status updates to sent

Other users receive message:received

## Message Features

Each message supports:

Sender information

Timestamp

Read receipts

Emoji reactions

Optimistic UI updates

Room-based delivery

Message Queue if server fails although the db is in memory so when server stops/restarts then all the previous message will disappear

Paginated message loading

REST-based fetching

Infinite scroll support
