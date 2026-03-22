"use client";
import { useEffect, useState } from "react";
import { sessions, type LiveSession, type Batch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import Link from "next/link";
import { Plus, Video, Loader2, Search } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

const STATUS_STYLE: Record<string, string> = {
  live: "bg-red-50 text-red-600 border-red-200",
  scheduled: "bg-blue-50 text-blue-600 border-blue-200",
  ended: "bg-secondary text-muted-foreground border-border",
  cancelled: "bg-secondary text-muted-foreground border-border",
};

export default function SessionsPage() {
  const { user } = useAuth();
  const [list, setList] = useState<LiveSession[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const isTutor = ["owner","admin","tutor"].includes(user?.role || "");

  useEffect(() => {
    Promise.all([sessions.list(), sessions.batches.list()])
      .then(([s, b]) => { setList(s); setBatches(b); })
      .finally(() => setLoading(false));
  }, []);

  const filtered = list.filter(s => s.title.toLowerCase().includes(search.toLowerCase()));
  const batchMap = Object.fromEntries(batches.map(b => [b.id, b.name]));

  return (
    <div className="p-8 max-w-5xl">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-serif">Sessions</h1>
        {isTutor && (
          <Link href="/dashboard/sessions/new"
            className="flex items-center gap-2 h-9 px-4 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors">
            <Plus className="w-4 h-4" />New session
          </Link>
        )}
      </div>

      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search sessions…"
          className="w-full h-9 pl-9 pr-4 rounded-lg border bg-card text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
      </div>

      <div className="bg-card border rounded-xl overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-48"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">
            <Video className="w-8 h-8 mx-auto mb-3 opacity-30" />
            <p className="text-sm">No sessions found</p>
          </div>
        ) : (
          <table className="w-full">
            <thead><tr className="border-b bg-secondary/40">
              {["Title","Batch","Date","Duration","Status",""].map(h => (
                <th key={h} className="text-left text-xs text-muted-foreground font-medium px-5 py-3">{h}</th>
              ))}
            </tr></thead>
            <tbody>
              {filtered.map(s => (
                <tr key={s.id} className="border-b last:border-0 hover:bg-secondary/30 transition-colors">
                  <td className="px-5 py-3 text-sm font-medium">{s.title}</td>
                  <td className="px-5 py-3 text-sm text-muted-foreground">{batchMap[s.batchId] || "—"}</td>
                  <td className="px-5 py-3 text-sm text-muted-foreground">{format(new Date(s.createdAt), "MMM d, h:mm a")}</td>
                  <td className="px-5 py-3 text-sm text-muted-foreground">{s.durationSeconds ? `${Math.round(s.durationSeconds/60)} min` : "—"}</td>
                  <td className="px-5 py-3">
                    <span className={cn("text-xs px-2 py-0.5 rounded-full border font-medium inline-flex items-center gap-1", STATUS_STYLE[s.status])}>
                      {s.status === "live" && <span className="w-1.5 h-1.5 rounded-full bg-red-500 live-dot" />}
                      {s.status}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <Link href={`/whiteboard/${s.id}`} className="text-xs text-primary hover:underline">
                      {s.status === "live" ? "Join" : s.status === "scheduled" ? "Start" : "View"}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
