import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import * as Y from "yjs";
import Redis from "ioredis";

const app = express();
const httpServer = createServer(app);
const PORT = process.env.PORT || 4004;

// ── Redis for cross-instance pub/sub ────────────────────────
const redisSub = new Redis(process.env.REDIS_URL!);
const redisPub = new Redis(process.env.REDIS_URL!);

// ── Socket.IO ────────────────────────────────────────────────
const io = new Server(httpServer, {
  cors: { origin: "*", credentials: true },
  transports: ["websocket", "polling"],
});

// ── In-memory state ──────────────────────────────────────────
// Per-session Yjs document for whiteboard CRDT
const ydocs = new Map<string, Y.Doc>();
// Per-session participant map: userId → { name, image }
const participants = new Map<string, Map<string, { name: string; image?: string; role: string }>>();
// Per-session chat history (last 100 messages)
const chatHistory = new Map<string, Array<{ userId: string; userName: string; message: string; timestamp: number }>>();
// Raised hands
const raisedHands = new Map<string, Set<string>>();

function getYDoc(sessionId: string): Y.Doc {
  if (!ydocs.has(sessionId)) {
    const doc = new Y.Doc();
    ydocs.set(sessionId, doc);
  }
  return ydocs.get(sessionId)!;
}

function getParticipants(sessionId: string) {
  if (!participants.has(sessionId)) participants.set(sessionId, new Map());
  return participants.get(sessionId)!;
}

function getChatHistory(sessionId: string) {
  if (!chatHistory.has(sessionId)) chatHistory.set(sessionId, []);
  return chatHistory.get(sessionId)!;
}

// ── Auth middleware ───────────────────────────────────────────
io.use(async (socket, next) => {
  const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.replace("Bearer ", "");
  if (!token) return next(new Error("Authentication required"));
  try {
    const res = await fetch(`${process.env.AUTH_SERVICE_URL}/verify`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json() as any;
    if (!data.valid) return next(new Error("Invalid token"));
    socket.data.userId = data.userId;
    socket.data.role = data.role;
    socket.data.orgId = data.orgId;
    next();
  } catch {
    next(new Error("Auth service unavailable"));
  }
});

// ── Connection handler ────────────────────────────────────────
io.on("connection", (socket) => {
  const { userId, role } = socket.data;
  console.log(`[realtime] connected: ${userId}`);

  // ── Join session ─────────────────────────────────────────
  socket.on("session:join", ({ sessionId, user }: { sessionId: string; user: { name: string; image?: string } }) => {
    socket.join(sessionId);
    socket.data.sessionId = sessionId;
    socket.data.userName = user.name;
    socket.data.userImage = user.image;

    // Add to participants
    const parts = getParticipants(sessionId);
    parts.set(userId, { name: user.name, image: user.image, role });

    // Send current state to the joining user
    const ydoc = getYDoc(sessionId);
    const state = Y.encodeStateAsUpdate(ydoc);
    socket.emit("whiteboard:init", { update: Buffer.from(state).toString("base64") });

    // Send chat history
    socket.emit("chat:history", getChatHistory(sessionId));

    // Send current participants
    socket.emit("session:participants", { participants: Array.from(parts.entries()).map(([id, u]) => ({ id, ...u })) });

    // Announce to room
    socket.to(sessionId).emit("session:joined", { user: { id: userId, name: user.name, image: user.image } });

    // Notify session-service (fire and forget)
    fetch(`${process.env.SESSION_SERVICE_URL}/sessions/${sessionId}/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-internal": "true" },
    }).catch(() => {});
  });

  // ── Whiteboard: Yjs CRDT update ──────────────────────────
  socket.on("whiteboard:update", ({ sessionId, update }: { sessionId: string; update: string }) => {
    const ydoc = getYDoc(sessionId);
    const uint8 = Buffer.from(update, "base64");
    Y.applyUpdate(ydoc, uint8);

    // Broadcast to all others in the session
    socket.to(sessionId).emit("whiteboard:update", { update });

    // Persist via Redis for new joiners on other instances
    redisPub.set(`wb:${sessionId}`, Buffer.from(Y.encodeStateAsUpdate(ydoc)).toString("base64"), "EX", 86400);
  });

  // ── Whiteboard: cursor position ──────────────────────────
  socket.on("whiteboard:cursor", ({ sessionId, x, y }: { sessionId: string; x: number; y: number }) => {
    socket.to(sessionId).emit("whiteboard:cursor", { userId, name: socket.data.userName, x, y });
  });

  // ── Chat ──────────────────────────────────────────────────
  socket.on("chat:message", ({ sessionId, message }: { sessionId: string; message: string }) => {
    if (!message?.trim() || message.length > 1000) return;
    const msg = { userId, userName: socket.data.userName, message: message.trim(), timestamp: Date.now() };
    const history = getChatHistory(sessionId);
    history.push(msg);
    if (history.length > 100) history.shift(); // keep last 100
    io.to(sessionId).emit("chat:message", msg);
  });

  // ── Quiz: launch (tutor only) ─────────────────────────────
  socket.on("quiz:launch", ({ sessionId, quiz }: { sessionId: string; quiz: unknown }) => {
    if (!["owner", "admin", "tutor"].includes(role)) return;
    io.to(sessionId).emit("quiz:launched", { quiz });
  });

  socket.on("quiz:end", ({ sessionId, quizId }: { sessionId: string; quizId: string }) => {
    if (!["owner", "admin", "tutor"].includes(role)) return;
    io.to(sessionId).emit("quiz:ended", { quizId });
  });

  socket.on("quiz:answer", ({ sessionId, quizId, answers }: any) => {
    // Forward to quiz-service for scoring
    fetch(`${process.env.QUIZ_SERVICE_URL}/quizzes/${quizId}/answer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, answers }),
    }).then(async (r) => {
      const result = await r.json() as any;
      socket.emit("quiz:result", result);
      // Broadcast updated leaderboard to tutor
      socket.to(sessionId).emit("quiz:answer_received", { userId, quizId });
    }).catch(() => {});
  });

  // ── Hand raise ────────────────────────────────────────────
  socket.on("hand:raise", ({ sessionId }: { sessionId: string }) => {
    if (!raisedHands.has(sessionId)) raisedHands.set(sessionId, new Set());
    raisedHands.get(sessionId)!.add(userId);
    io.to(sessionId).emit("hand:raise", { userId, userName: socket.data.userName });
  });

  socket.on("hand:lower", ({ sessionId }: { sessionId: string }) => {
    raisedHands.get(sessionId)?.delete(userId);
    io.to(sessionId).emit("hand:lower", { userId });
  });

  // ── Session end (tutor) ───────────────────────────────────
  socket.on("session:end", ({ sessionId }: { sessionId: string }) => {
    if (!["owner", "admin", "tutor"].includes(role)) return;
    io.to(sessionId).emit("session:ended", { sessionId });

    // Save final whiteboard snapshot
    const ydoc = ydocs.get(sessionId);
    if (ydoc) {
      const snapshot = Buffer.from(Y.encodeStateAsUpdate(ydoc)).toString("base64");
      fetch(`${process.env.SESSION_SERVICE_URL}/sessions/${sessionId}/snapshot`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ snapshot }),
      }).catch(() => {});
    }

    // Cleanup after delay
    setTimeout(() => {
      ydocs.delete(sessionId);
      participants.delete(sessionId);
      raisedHands.delete(sessionId);
    }, 60_000);
  });

  // ── Disconnect ────────────────────────────────────────────
  socket.on("disconnect", () => {
    const sessionId = socket.data.sessionId;
    if (!sessionId) return;
    const parts = getParticipants(sessionId);
    parts.delete(userId);
    raisedHands.get(sessionId)?.delete(userId);
    socket.to(sessionId).emit("session:left", { userId });

    fetch(`${process.env.SESSION_SERVICE_URL}/sessions/${sessionId}/leave`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-internal": "true" },
    }).catch(() => {});
  });
});

// ── Redis cross-instance sync ────────────────────────────────
redisSub.subscribe("eduboard:events", (err) => {
  if (err) console.error("[realtime] redis subscribe error", err);
});
redisSub.on("message", (_channel, message) => {
  try {
    const { event, payload } = JSON.parse(message);
    if (event === "session.ended") {
      io.to(payload.sessionId).emit("session:ended", { sessionId: payload.sessionId });
    }
  } catch {}
});

app.get("/health", (_req, res) => res.json({ service: "realtime", status: "ok", connections: io.engine.clientsCount }));

httpServer.listen(PORT, () => console.log(`[realtime-service] running on :${PORT}`));
