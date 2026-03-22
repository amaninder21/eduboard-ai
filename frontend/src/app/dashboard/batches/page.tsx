"use client";
import { useEffect, useState } from "react";
import { sessions, type Batch, type Subject } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { Plus, Users, Loader2, BookOpen } from "lucide-react";

export default function BatchesPage() {
  const { user } = useAuth();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", subjectId: "", description: "" });
  const [saving, setSaving] = useState(false);
  const isTutor = ["owner","admin","tutor"].includes(user?.role || "");

  useEffect(() => {
    Promise.all([sessions.batches.list(), sessions.subjects.list()])
      .then(([b, s]) => { setBatches(b); setSubjects(s); })
      .finally(() => setLoading(false));
  }, []);

  async function createBatch(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const batch = await sessions.batches.create(form);
      setBatches(prev => [...prev, batch]);
      setShowForm(false);
      setForm({ name: "", subjectId: "", description: "" });
    } finally { setSaving(false); }
  }

  const subjectMap = Object.fromEntries(subjects.map(s => [s.id, s.name]));

  return (
    <div className="p-8 max-w-4xl">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-serif">Batches</h1>
        {isTutor && <button onClick={() => setShowForm(v => !v)}
          className="flex items-center gap-2 h-9 px-4 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors">
          <Plus className="w-4 h-4" />New batch
        </button>}
      </div>

      {showForm && (
        <div className="bg-card border rounded-xl p-5 mb-6">
          <h2 className="text-sm font-medium mb-4">Create batch</h2>
          <form onSubmit={createBatch} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium mb-1 block">Batch name</label>
                <input value={form.name} onChange={e => setForm(f => ({...f, name: e.target.value}))}
                  placeholder="e.g. Class XII - A" required
                  className="w-full h-9 px-3 rounded-lg border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block">Subject</label>
                <select value={form.subjectId} onChange={e => setForm(f => ({...f, subjectId: e.target.value}))} required
                  className="w-full h-9 px-3 rounded-lg border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30">
                  <option value="">Select subject</option>
                  {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="text-xs font-medium mb-1 block">Description (optional)</label>
              <input value={form.description} onChange={e => setForm(f => ({...f, description: e.target.value}))}
                placeholder="e.g. JEE preparation batch"
                className="w-full h-9 px-3 rounded-lg border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
            </div>
            <div className="flex gap-2">
              <button type="submit" disabled={saving}
                className="h-8 px-4 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 transition-colors disabled:opacity-60 flex items-center gap-1.5">
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}Create
              </button>
              <button type="button" onClick={() => setShowForm(false)}
                className="h-8 px-4 bg-secondary text-muted-foreground rounded-lg text-xs font-medium hover:bg-secondary/80 transition-colors">
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center h-48"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
      ) : batches.length === 0 ? (
        <div className="bg-card border rounded-xl flex flex-col items-center justify-center h-48 text-muted-foreground">
          <Users className="w-8 h-8 mb-3 opacity-30" />
          <p className="text-sm">No batches yet</p>
          {isTutor && <button onClick={() => setShowForm(true)} className="mt-2 text-sm text-primary hover:underline">Create your first batch</button>}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4">
          {batches.map(b => (
            <div key={b.id} className="bg-card border rounded-xl p-5 hover:border-primary/30 transition-colors">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <p className="font-medium text-sm">{b.name}</p>
                  {b.description && <p className="text-xs text-muted-foreground mt-0.5">{b.description}</p>}
                </div>
                <div className="bg-primary/10 rounded-lg p-1.5"><Users className="w-4 h-4 text-primary" /></div>
              </div>
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span className="flex items-center gap-1"><BookOpen className="w-3 h-3" />{subjectMap[b.subjectId] || "—"}</span>
                <span>Max {b.maxStudents} students</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
