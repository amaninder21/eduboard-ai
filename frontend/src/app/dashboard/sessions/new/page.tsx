"use client";
import { useEffect, useState } from "react";
import { sessions, type Batch } from "@/lib/api";
import { useRouter } from "next/navigation";
import { Loader2, ArrowLeft } from "lucide-react";
import Link from "next/link";

export default function NewSessionPage() {
  const router = useRouter();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ title: "", batchId: "", scheduledAt: "", notes: "" });
  const [error, setError] = useState("");

  useEffect(() => { sessions.batches.list().then(setBatches); }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const session = await sessions.create({
        title: form.title,
        batchId: form.batchId,
        scheduledAt: form.scheduledAt || undefined,
        notes: form.notes || undefined,
      });
      router.push(`/whiteboard/${session.id}`);
    } catch (err: any) {
      setError(err.message);
      setLoading(false);
    }
  }

  return (
    <div className="p-8 max-w-xl">
      <Link href="/dashboard/sessions" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-6">
        <ArrowLeft className="w-4 h-4" />Back to sessions
      </Link>
      <h1 className="text-2xl font-serif mb-6">New session</h1>

      <div className="bg-card border rounded-xl p-6">
        {error && <div className="bg-destructive/10 text-destructive text-sm px-3 py-2 rounded-lg mb-4">{error}</div>}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-sm font-medium mb-1.5 block">Session title</label>
            <input type="text" value={form.title} onChange={e => setForm(f => ({...f, title: e.target.value}))}
              placeholder="e.g. Chapter 4 — Newton's Laws" required
              className="w-full h-10 px-3 rounded-lg border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
          </div>
          <div>
            <label className="text-sm font-medium mb-1.5 block">Batch</label>
            <select value={form.batchId} onChange={e => setForm(f => ({...f, batchId: e.target.value}))} required
              className="w-full h-10 px-3 rounded-lg border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30">
              <option value="">Select a batch</option>
              {batches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            {batches.length === 0 && (
              <p className="text-xs text-muted-foreground mt-1.5">
                No batches yet. <Link href="/dashboard/batches" className="text-primary hover:underline">Create one first.</Link>
              </p>
            )}
          </div>
          <div>
            <label className="text-sm font-medium mb-1.5 block">Schedule for (optional)</label>
            <input type="datetime-local" value={form.scheduledAt} onChange={e => setForm(f => ({...f, scheduledAt: e.target.value}))}
              className="w-full h-10 px-3 rounded-lg border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
          </div>
          <div>
            <label className="text-sm font-medium mb-1.5 block">Notes (optional)</label>
            <textarea value={form.notes} onChange={e => setForm(f => ({...f, notes: e.target.value}))}
              placeholder="Topics to cover, materials needed…" rows={3}
              className="w-full px-3 py-2 rounded-lg border bg-background text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary/30" />
          </div>
          <button type="submit" disabled={loading || !form.batchId}
            className="w-full h-10 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-60 flex items-center justify-center gap-2">
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            Start session
          </button>
        </form>
      </div>
    </div>
  );
}
