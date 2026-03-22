"use client";
import { useState, useRef } from "react";
import { ai } from "@/lib/api";
import { Bot, Loader2, Copy, Plus, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  sessionId: string;
  isTutor: boolean;
  onInsert: (text: string) => void;
}

type Feature = "lesson_plan" | "explain" | "doubt" | "practice";

const FEATURES: { id: Feature; label: string; placeholder: string }[] = [
  { id: "lesson_plan", label: "Lesson plan", placeholder: "Topic (e.g. Newton's 2nd Law)" },
  { id: "explain",     label: "Explain concept", placeholder: "Concept to explain" },
  { id: "doubt",       label: "Answer doubt", placeholder: "Student's question" },
  { id: "practice",    label: "Practice questions", placeholder: "Topic for practice" },
];

export function AIPanel({ sessionId, isTutor, onInsert }: Props) {
  const [feature, setFeature] = useState<Feature>("lesson_plan");
  const [input, setInput] = useState("");
  const [subject, setSubject] = useState("Physics");
  const [output, setOutput] = useState("");
  const [loading, setLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  async function handleGenerate() {
    if (!input.trim() || loading) return;
    abortRef.current?.abort();
    abortRef.current = new AbortController();
    setOutput("");
    setLoading(true);

    try {
      let res: Response;
      if (feature === "lesson_plan") {
        res = await ai.streamLessonPlan({ topic: input, subject, sessionId });
      } else if (feature === "explain") {
        res = await ai.streamExplain({ concept: input, sessionId });
      } else if (feature === "doubt") {
        res = await ai.streamDoubt({ question: input, sessionId });
      } else {
        const data = await ai.practiceQuestions({ topic: input, sessionId });
        setOutput(data.questions);
        setLoading(false);
        return;
      }

      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      if (!reader) return;

      let accumulated = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value);
        const lines = chunk.split("\n");
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = line.slice(6).trim();
            if (data === "[DONE]") break;
            try {
              const { text } = JSON.parse(data);
              accumulated += text;
              setOutput(accumulated);
            } catch {}
          }
        }
      }
    } catch (err: any) {
      if (err.name !== "AbortError") setOutput("Error generating content. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const current = FEATURES.find(f => f.id === feature)!;

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3 border-b flex items-center gap-2">
        <Bot className="w-4 h-4 text-primary" />
        <span className="text-sm font-medium">AI Assistant</span>
      </div>

      <div className="p-3 space-y-2.5 border-b">
        {/* Feature selector */}
        <div className="grid grid-cols-2 gap-1.5">
          {FEATURES.map(f => (
            <button key={f.id} onClick={() => { setFeature(f.id); setOutput(""); }}
              className={cn("text-xs py-1.5 px-2 rounded-md font-medium transition-colors",
                feature === f.id ? "bg-primary/10 text-primary" : "bg-secondary text-muted-foreground hover:text-foreground")}>
              {f.label}
            </button>
          ))}
        </div>

        {/* Subject (for lesson plan) */}
        {feature === "lesson_plan" && (
          <select value={subject} onChange={e => setSubject(e.target.value)}
            className="w-full h-8 px-2 rounded-md border bg-background text-xs focus:outline-none">
            {["Physics","Chemistry","Mathematics","Biology","English","History","Geography","Computer Science"].map(s =>
              <option key={s}>{s}</option>)}
          </select>
        )}

        {/* Input */}
        <textarea value={input} onChange={e => setInput(e.target.value)}
          placeholder={current.placeholder}
          onKeyDown={e => { if (e.key === "Enter" && e.metaKey) handleGenerate(); }}
          rows={2}
          className="w-full px-3 py-2 rounded-lg border bg-background text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary/30" />

        <button onClick={handleGenerate} disabled={loading || !input.trim()}
          className="w-full h-8 bg-primary text-white rounded-md text-xs font-medium hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
          {loading ? <><Loader2 className="w-3.5 h-3.5 animate-spin" />Generating…</> : "Generate"}
        </button>
      </div>

      {/* Output */}
      <div className="flex-1 overflow-y-auto p-3">
        {output ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs text-muted-foreground font-medium">Result</span>
              <div className="flex gap-1">
                <button onClick={() => navigator.clipboard.writeText(output)}
                  className="h-6 px-2 text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 rounded hover:bg-secondary transition-colors">
                  <Copy className="w-3 h-3" />Copy
                </button>
                {isTutor && (
                  <button onClick={() => onInsert(output)}
                    className="h-6 px-2 text-xs text-primary hover:bg-primary/10 flex items-center gap-1 rounded transition-colors">
                    <Plus className="w-3 h-3" />Add to board
                  </button>
                )}
              </div>
            </div>
            <div className="text-xs text-foreground leading-relaxed whitespace-pre-wrap bg-secondary/50 rounded-lg p-3">
              {output}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground">
            <Bot className="w-8 h-8 mb-2 opacity-30" />
            <p className="text-xs">Choose a feature and enter a topic to get started</p>
          </div>
        )}
      </div>
    </div>
  );
}
