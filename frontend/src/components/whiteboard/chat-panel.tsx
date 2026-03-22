"use client";
import { useState, useEffect, useRef } from "react";
import { MessageSquare, Send } from "lucide-react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";

interface Message { userId: string; userName: string; message: string; timestamp: number; }
interface Props { messages: Message[]; currentUserId: string; onSend: (msg: string) => void; }

export function ChatPanel({ messages, currentUserId, onSend }: Props) {
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  function handleSend() {
    if (!input.trim()) return;
    onSend(input.trim());
    setInput("");
  }

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3 border-b flex items-center gap-2">
        <MessageSquare className="w-4 h-4 text-primary" />
        <span className="text-sm font-medium">Chat</span>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground">
            <MessageSquare className="w-8 h-8 mb-2 opacity-30" />
            <p className="text-xs">No messages yet</p>
          </div>
        ) : messages.map((msg, i) => {
          const isMe = msg.userId === currentUserId;
          return (
            <div key={i} className={cn("flex flex-col", isMe ? "items-end" : "items-start")}>
              {!isMe && <p className="text-[10px] text-muted-foreground mb-0.5 px-1">{msg.userName}</p>}
              <div className={cn("max-w-[85%] px-3 py-2 rounded-xl text-xs leading-relaxed",
                isMe ? "bg-primary text-white rounded-tr-sm" : "bg-secondary rounded-tl-sm")}>
                {msg.message}
              </div>
              <p className="text-[10px] text-muted-foreground mt-0.5 px-1">
                {format(new Date(msg.timestamp), "h:mm a")}
              </p>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <div className="p-3 border-t flex gap-2">
        <input value={input} onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === "Enter" && !e.shiftKey && handleSend()}
          placeholder="Type a message…"
          className="flex-1 h-8 px-3 rounded-lg border bg-background text-xs focus:outline-none focus:ring-2 focus:ring-primary/30" />
        <button onClick={handleSend} disabled={!input.trim()}
          className="h-8 w-8 bg-primary text-white rounded-lg flex items-center justify-center hover:bg-primary/90 transition-colors disabled:opacity-50">
          <Send className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
