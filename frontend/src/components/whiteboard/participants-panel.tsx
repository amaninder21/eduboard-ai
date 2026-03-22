"use client";
import { Users, Hand } from "lucide-react";
import { cn } from "@/lib/utils";

interface Participant { id: string; name: string; image?: string; role: string; }
interface Props { participants: Participant[]; raisedHands: Set<string>; currentUserId: string; }

export function ParticipantsPanel({ participants, raisedHands, currentUserId }: Props) {
  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3 border-b flex items-center gap-2">
        <Users className="w-4 h-4 text-primary" />
        <span className="text-sm font-medium">Participants ({participants.length})</span>
      </div>
      <div className="flex-1 overflow-y-auto p-3 space-y-1">
        {participants.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground">
            <Users className="w-8 h-8 mb-2 opacity-30" />
            <p className="text-xs">No participants yet</p>
          </div>
        ) : participants.map(p => (
          <div key={p.id} className={cn("flex items-center gap-2.5 px-3 py-2 rounded-lg", p.id === currentUserId && "bg-secondary/50")}>
            <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center text-primary text-xs font-semibold flex-shrink-0">
              {p.name.slice(0,2).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium truncate">{p.name}{p.id === currentUserId ? " (you)" : ""}</p>
              <p className="text-[10px] text-muted-foreground capitalize">{p.role}</p>
            </div>
            {raisedHands.has(p.id) && (
              <Hand className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
