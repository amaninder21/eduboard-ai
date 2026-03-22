"use client";
import { useState } from "react";
import { HelpCircle, Loader2, CheckCircle, XCircle, Plus } from "lucide-react";
import { ai, quizzes, type QuizQuestion } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Socket } from "socket.io-client";

interface Props {
  sessionId: string;
  isTutor: boolean;
  activeQuiz: { id: string; title: string; questions: QuizQuestion[] } | null;
  currentUserId: string;
  socket: Socket | null;
}

export function QuizPanel({ sessionId, isTutor, activeQuiz, currentUserId, socket }: Props) {
  const [topic, setTopic] = useState("");
  const [subject, setSubject] = useState("Physics");
  const [generating, setGenerating] = useState(false);
  const [generatedQuestions, setGeneratedQuestions] = useState<QuizQuestion[]>([]);
  const [selected, setSelected] = useState<Record<string, number>>({});
  const [result, setResult] = useState<{ score: number; feedback: any[] } | null>(null);
  const [submitted, setSubmitted] = useState(false);

  async function generateQuiz() {
    if (!topic.trim()) return;
    setGenerating(true);
    try {
      const { questions } = await ai.generateQuiz({ topic, subject, numQuestions: 5, sessionId });
      setGeneratedQuestions(questions);
    } finally { setGenerating(false); }
  }

  async function launchQuiz() {
    if (!generatedQuestions.length) return;
    const quiz = await quizzes.create({ title: `Quiz: ${topic}`, batchId: "00000000-0000-0000-0000-000000000000", sessionId, questions: generatedQuestions });
    socket?.emit("quiz:launch", { sessionId, quiz: { id: quiz.id, title: quiz.title, questions: generatedQuestions } });
  }

  async function submitAnswers() {
    if (!activeQuiz) return;
    const answers = Object.entries(selected).map(([questionId, selectedIndex]) => ({ questionId, selectedIndex }));
    const res = await quizzes.answer(activeQuiz.id, answers);
    setResult(res as any);
    setSubmitted(true);
  }

  // Student view — active quiz
  if (activeQuiz && !isTutor) {
    return (
      <div className="flex flex-col h-full">
        <div className="px-4 py-3 border-b flex items-center gap-2">
          <HelpCircle className="w-4 h-4 text-primary" />
          <span className="text-sm font-medium">Quiz — {activeQuiz.title}</span>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {submitted && result ? (
            <div className="text-center py-6">
              <div className={cn("text-4xl font-serif mb-2", result.score >= 70 ? "text-green-600" : "text-amber-600")}>{result.score}%</div>
              <p className="text-sm text-muted-foreground mb-4">{result.score >= 70 ? "Great job!" : "Keep practising!"}</p>
              {(result.feedback as any[]).map((f, i) => (
                <div key={i} className="flex items-center gap-2 text-sm text-left mb-2">
                  {f.correct ? <CheckCircle className="w-4 h-4 text-green-500 flex-shrink-0" /> : <XCircle className="w-4 h-4 text-red-500 flex-shrink-0" />}
                  <span className={f.correct ? "text-green-700" : "text-red-700"}>{activeQuiz.questions[i]?.question?.slice(0,60)}…</span>
                </div>
              ))}
            </div>
          ) : (
            <>
              {activeQuiz.questions.map((q, qi) => (
                <div key={q.id} className="space-y-2">
                  <p className="text-sm font-medium">{qi + 1}. {q.question}</p>
                  <div className="space-y-1.5">
                    {q.options.map((opt, oi) => (
                      <button key={oi} onClick={() => setSelected(s => ({ ...s, [q.id]: oi }))}
                        className={cn("w-full text-left text-xs px-3 py-2 rounded-lg border transition-colors",
                          selected[q.id] === oi ? "bg-primary/10 border-primary text-primary" : "bg-secondary hover:bg-secondary/80")}>
                        {String.fromCharCode(65 + oi)}. {opt}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <button onClick={submitAnswers}
                disabled={Object.keys(selected).length < activeQuiz.questions.length}
                className="w-full h-9 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50">
                Submit answers
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  // Tutor view — generate and launch
  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3 border-b flex items-center gap-2">
        <HelpCircle className="w-4 h-4 text-primary" />
        <span className="text-sm font-medium">Quiz</span>
      </div>
      <div className="p-3 space-y-3 border-b">
        <select value={subject} onChange={e => setSubject(e.target.value)}
          className="w-full h-8 px-2 rounded-md border bg-background text-xs">
          {["Physics","Chemistry","Mathematics","Biology","English","Computer Science"].map(s => <option key={s}>{s}</option>)}
        </select>
        <input value={topic} onChange={e => setTopic(e.target.value)} placeholder="Topic for quiz"
          className="w-full h-8 px-3 rounded-lg border bg-background text-xs focus:outline-none focus:ring-2 focus:ring-primary/30" />
        <button onClick={generateQuiz} disabled={generating || !topic.trim()}
          className="w-full h-8 bg-secondary text-foreground rounded-md text-xs font-medium hover:bg-secondary/80 transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5">
          {generating ? <><Loader2 className="w-3.5 h-3.5 animate-spin" />Generating…</> : "Generate quiz"}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {generatedQuestions.length > 0 ? (
          <>
            <div className="text-xs text-muted-foreground">{generatedQuestions.length} questions generated</div>
            {generatedQuestions.map((q, i) => (
              <div key={q.id} className="bg-secondary/50 rounded-lg p-3 space-y-1.5">
                <p className="text-xs font-medium">{i+1}. {q.question}</p>
                {q.options.map((opt, oi) => (
                  <p key={oi} className={cn("text-xs px-2 py-1 rounded", oi === q.correctIndex ? "bg-green-50 text-green-700" : "text-muted-foreground")}>
                    {String.fromCharCode(65+oi)}. {opt}
                  </p>
                ))}
              </div>
            ))}
            <button onClick={launchQuiz}
              className="w-full h-9 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors">
              Launch quiz for students
            </button>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground">
            <HelpCircle className="w-8 h-8 mb-2 opacity-30" />
            <p className="text-xs">Generate a quiz to launch to your students</p>
          </div>
        )}
      </div>
    </div>
  );
}
