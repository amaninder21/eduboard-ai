"use client";
import { useEffect, useState } from "react";
import { sessions, type LiveSession, type Batch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import Link from "next/link";
import { Video, Users, Clock, Plus, ArrowRight, Loader2 } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

export default function DashboardPage() {
  const { user } = useAuth();
  const [sessionList, setSessionList] = useState<LiveSession[]>([]);
  const [batchList, setBatchList] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([sessions.list(), sessions.batches.list()])
      .then(([s, b]) => { setSessionList(s); setBatchList(b); })
      .finally(() => setLoading(false));
  }, []);

  const isTutor = ["owner","admin","tutor"].includes(user?.role || "");
  const liveSession = sessionList.find(s => s.status === "live");
  const upcoming = sessionList.filter(s => s.status === "scheduled").slice(0,3);
  const recent = sessionList.filter(s => s.status === "ended").slice(0,5);

  if (loading) return <div className="flex items-center justify-center h-64"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;

  return (
    <div className="p-8 max-w-5xl">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-serif">Good {greet()}, {user?.name?.split(" ")[0]}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Here's what's happening today</p>
        </div>
        {isTutor && (
          <Link href="/dashboard/sessions/new"
            className="flex items-center gap-2 h-9 px-4 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors">
            <Plus className="w-4 h-4" />New session
          </Link>
        )}
      </div>

      {/* Live session banner */}
      {liveSession && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="w-2 h-2 rounded-full bg-red-500 live-dot" />
            <div>
              <p className="text-sm font-medium text-red-900">Session in progress</p>
              <p className="text-xs text-red-600">{liveSession.title}</p>
            </div>
          </div>
          <Link href={`/whiteboard/${liveSession.id}`}
            className="text-xs font-medium text-red-700 hover:text-red-900 flex items-center gap-1">
            Join now <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4 mb-8">
        {[
          { label: "Total sessions", value: sessionList.length, icon: Video, color: "text-primary" },
          { label: "Active batches", value: batchList.length, icon: Users, color: "text-blue-500" },
          { label: "Hours taught", value: Math.round(sessionList.filter(s=>s.durationSeconds).reduce((a,s)=>a+(s.durationSeconds||0),0)/3600), icon: Clock, color: "text-amber-500" },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="bg-card border rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm text-muted-foreground">{label}</p>
              <Icon className={cn("w-4 h-4", color)} />
            </div>
            <p className="text-3xl font-serif">{value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-6">
        {/* Upcoming */}
        <div className="bg-card border rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b flex items-center justify-between">
            <p className="text-sm font-medium">Upcoming sessions</p>
            <Link href="/dashboard/sessions" className="text-xs text-primary hover:underline">View all</Link>
          </div>
          {upcoming.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">No upcoming sessions</div>
          ) : (
            <div className="divide-y">
              {upcoming.map(s => (
                <div key={s.id} className="px-5 py-3 flex items-center justify-between hover:bg-secondary/50 transition-colors">
                  <div>
                    <p className="text-sm font-medium">{s.title}</p>
                    <p className="text-xs text-muted-foreground">{s.scheduledAt ? format(new Date(s.scheduledAt), "MMM d, h:mm a") : "—"}</p>
                  </div>
                  <Link href={`/whiteboard/${s.id}`} className="text-xs text-primary hover:underline">Start</Link>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent sessions */}
        <div className="bg-card border rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b flex items-center justify-between">
            <p className="text-sm font-medium">Recent sessions</p>
            <Link href="/dashboard/sessions" className="text-xs text-primary hover:underline">View all</Link>
          </div>
          {recent.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">No sessions yet</div>
          ) : (
            <div className="divide-y">
              {recent.map(s => (
                <div key={s.id} className="px-5 py-3 flex items-center justify-between hover:bg-secondary/50 transition-colors">
                  <div>
                    <p className="text-sm font-medium">{s.title}</p>
                    <p className="text-xs text-muted-foreground">{format(new Date(s.createdAt), "MMM d")}{s.durationSeconds ? ` · ${Math.round(s.durationSeconds/60)} min` : ""}</p>
                  </div>
                  <span className="text-xs text-muted-foreground px-2 py-0.5 bg-secondary rounded-full">Ended</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function greet() {
  const h = new Date().getHours();
  return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
}
