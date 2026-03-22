"use client";
import { useEffect, useRef, useState, useCallback } from "react";
import { Tldraw, type Editor } from "tldraw";
import "tldraw/tldraw.css";
import { io, type Socket } from "socket.io-client";
import { getAccessToken, sessions, type LiveSession } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useParams, useRouter } from "next/navigation";
import { Bot, MessageSquare, HelpCircle, Users, Hand, PhoneOff, Wifi, WifiOff, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { AIPanel } from "@/components/whiteboard/ai-panel";
import { ChatPanel } from "@/components/whiteboard/chat-panel";
import { QuizPanel } from "@/components/whiteboard/quiz-panel";
import { ParticipantsPanel } from "@/components/whiteboard/participants-panel";

type Panel = "ai" | "chat" | "quiz" | "participants" | null;

const WS_URL = process.env.NEXT_PUBLIC_WS_URL || "http://localhost:4004";

export default function WhiteboardPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const { user } = useAuth();
  const router = useRouter();
  const socketRef = useRef<Socket | null>(null);
  const editorRef = useRef<Editor | null>(null);
  const isApplyingRemote = useRef(false);

  const [session, setSession] = useState<LiveSession | null>(null);
  const [panel, setPanel] = useState<Panel>("ai");
  const [connected, setConnected] = useState(false);
  const [participants, setParticipants] = useState<any[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const [raisedHands, setRaisedHands] = useState<Set<string>>(new Set());
  const [activeQuiz, setActiveQuiz] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const isTutor = ["owner","admin","tutor"].includes(user?.role || "");

  // Load session
  useEffect(() => {
    sessions.get(sessionId).then(s => { setSession(s); setLoading(false); }).catch(() => router.push("/dashboard"));
  }, [sessionId]);

  // Connect socket
  useEffect(() => {
    if (!user) return;
    const token = getAccessToken();
    const socket = io(WS_URL, { auth: { token }, transports: ["websocket","polling"] });
    socketRef.current = socket;

    socket.on("connect", () => {
      setConnected(true);
      socket.emit("session:join", { sessionId, user: { name: user.name, image: user.image } });
    });
    socket.on("disconnect", () => setConnected(false));

    socket.on("whiteboard:init", ({ update }: { update: string }) => {
      if (!editorRef.current) return;
      try {
        const data = Uint8Array.from(atob(update), c => c.charCodeAt(0));
        // Apply Yjs state update to tldraw store via snapshot
        // tldraw v2 uses its own store format — we sync via snapshot below
      } catch {}
    });

    socket.on("whiteboard:update", ({ snapshot }: { snapshot: unknown }) => {
      if (!editorRef.current || isApplyingRemote.current) return;
      try {
        isApplyingRemote.current = true;
        editorRef.current.store.loadSnapshot(snapshot as any);
      } finally { setTimeout(() => { isApplyingRemote.current = false; }, 50); }
    });

    socket.on("session:participants", ({ participants: p }: any) => setParticipants(p));
    socket.on("session:joined", ({ user: u }: any) => setParticipants(prev => prev.some(p => p.id === u.id) ? prev : [...prev, u]));
    socket.on("session:left", ({ userId }: any) => setParticipants(prev => prev.filter(p => p.id !== userId)));
    socket.on("chat:history", (history: any[]) => setMessages(history));
    socket.on("chat:message", (msg: any) => setMessages(prev => [...prev, msg]));
    socket.on("quiz:launched", ({ quiz }: any) => { setActiveQuiz(quiz); setPanel("quiz"); });
    socket.on("quiz:ended", () => setActiveQuiz(null));
    socket.on("hand:raise", ({ userId, userName }: any) => setRaisedHands(prev => new Set([...prev, userId])));
    socket.on("hand:lower", ({ userId }: any) => setRaisedHands(prev => { const s = new Set(prev); s.delete(userId); return s; }));
    socket.on("session:ended", () => router.push("/dashboard/sessions"));

    return () => { socket.disconnect(); };
  }, [sessionId, user]);

  const handleMount = useCallback((editor: Editor) => {
    editorRef.current = editor;
    if (!isTutor) return;

    let timer: ReturnType<typeof setTimeout>;
    editor.store.listen(() => {
      if (isApplyingRemote.current) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        const snapshot = editor.store.getSnapshot();
        // Broadcast snapshot to room
        socketRef.current?.emit("whiteboard:update", { sessionId, snapshot });
        // Persist to session-service
        sessions.saveSnapshot(sessionId, snapshot).catch(() => {});
      }, 600);
    }, { scope: "document" });
  }, [sessionId, isTutor]);

  const sendMessage = useCallback((message: string) => {
    socketRef.current?.emit("chat:message", { sessionId, message });
  }, [sessionId]);

  const toggleHand = useCallback(() => {
    const raised = raisedHands.has(user?.id || "");
    socketRef.current?.emit(raised ? "hand:lower" : "hand:raise", { sessionId });
  }, [sessionId, user, raisedHands]);

  const endSession = useCallback(async () => {
    await sessions.end(sessionId);
    socketRef.current?.emit("session:end", { sessionId });
    router.push("/dashboard/sessions");
  }, [sessionId]);

  if (loading) return <div className="flex items-center justify-center h-screen"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;

  const panelBtns = [
    { id: "ai" as Panel, icon: Bot, label: "AI" },
    { id: "chat" as Panel, icon: MessageSquare, label: "Chat" },
    { id: "participants" as Panel, icon: Users, label: `People (${participants.length})` },
    { id: "quiz" as Panel, icon: HelpCircle, label: "Quiz" },
  ];

  return (
    <div className="h-screen flex flex-col overflow-hidden">
      {/* Header bar */}
      <header className="h-11 border-b bg-card flex items-center px-3 gap-2 shrink-0 z-10">
        <div className="flex items-center gap-2 min-w-0">
          <span className={cn("w-1.5 h-1.5 rounded-full flex-shrink-0", connected ? "bg-green-500 live-dot" : "bg-red-400")} />
          <span className="text-sm font-medium truncate">{session?.title}</span>
        </div>
        <div className="flex-1" />
        <div className="flex items-center gap-1">
          {panelBtns.map(({ id, icon: Icon, label }) => (
            <button key={id} onClick={() => setPanel(panel === id ? null : id)}
              className={cn("flex items-center gap-1.5 h-7 px-3 rounded-md text-xs font-medium transition-colors",
                panel === id ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-secondary hover:text-foreground")}>
              <Icon className="w-3.5 h-3.5" /><span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>
        <div className="w-px h-4 bg-border mx-1" />
        {!isTutor && (
          <button onClick={toggleHand}
            className={cn("flex items-center gap-1.5 h-7 px-3 rounded-md text-xs font-medium transition-colors",
              raisedHands.has(user?.id || "") ? "bg-amber-50 text-amber-600" : "text-muted-foreground hover:bg-secondary")}>
            <Hand className="w-3.5 h-3.5" /><span className="hidden sm:inline">Raise hand</span>
          </button>
        )}
        {isTutor && (
          <button onClick={endSession}
            className="flex items-center gap-1.5 h-7 px-3 rounded-md text-xs font-medium bg-destructive/10 text-destructive hover:bg-destructive/20 transition-colors">
            <PhoneOff className="w-3.5 h-3.5" /><span className="hidden sm:inline">End</span>
          </button>
        )}
      </header>

      <div className="flex-1 flex overflow-hidden">
        {/* Whiteboard canvas */}
        <div className="flex-1 relative">
          <Tldraw onMount={handleMount} hideUi={!isTutor} />
          {!isTutor && (
            <div className="absolute top-2 left-2 bg-background/80 backdrop-blur text-xs text-muted-foreground px-2 py-1 rounded border pointer-events-none">
              View only
            </div>
          )}
        </div>

        {/* Side panel */}
        {panel && (
          <div className="w-72 shrink-0 border-l bg-card flex flex-col overflow-hidden">
            {panel === "ai" && <AIPanel sessionId={sessionId} isTutor={isTutor} onInsert={(text) => {
              editorRef.current?.createShapes([{ type: "text", x: 120 + Math.random()*200, y: 80 + Math.random()*200, props: { text, font: "sans", size: "m" } }]);
            }} />}
            {panel === "chat" && <ChatPanel messages={messages} currentUserId={user?.id || ""} onSend={sendMessage} />}
            {panel === "quiz" && <QuizPanel sessionId={sessionId} isTutor={isTutor} activeQuiz={activeQuiz} currentUserId={user?.id || ""} socket={socketRef.current} />}
            {panel === "participants" && <ParticipantsPanel participants={participants} raisedHands={raisedHands} currentUserId={user?.id || ""} />}
          </div>
        )}
      </div>
    </div>
  );
}
