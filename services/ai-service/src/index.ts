import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import morgan from "morgan";
import { Router } from "express";
import OpenAI from "openai";
import { z } from "zod";
import { requireAuth, requireRole } from "./middleware/auth.middleware";
import { validate } from "./middleware/validate.middleware";
import { errorHandler } from "./middleware/error.middleware";
import { db } from "./db";
import { aiLogs } from "./db/schema";

const app = express();
const PORT = process.env.PORT || 4005;

app.use(helmet());
app.use(cors({ origin: "*", credentials: true }));
app.use(morgan("combined"));
app.use(express.json());

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const router = Router();

// ── Schemas ──────────────────────────────────────────────────
const lessonPlanSchema = z.object({
  topic: z.string().min(1).max(200),
  subject: z.string().min(1).max(100),
  gradeLevel: z.string().optional(),
  durationMinutes: z.number().int().min(15).max(180).default(60),
  sessionId: z.string().uuid().optional(),
});

const quizGenSchema = z.object({
  topic: z.string().min(1).max(200),
  subject: z.string().min(1).max(100),
  numQuestions: z.number().int().min(3).max(20).default(5),
  difficulty: z.enum(["easy", "medium", "hard"]).default("medium"),
  sessionId: z.string().uuid().optional(),
});

const explanationSchema = z.object({
  concept: z.string().min(1).max(500),
  context: z.string().optional(),
  sessionId: z.string().uuid().optional(),
});

const doubtSchema = z.object({
  question: z.string().min(1).max(1000),
  topic: z.string().optional(),
  sessionId: z.string().uuid().optional(),
});

const practiceSchema = z.object({
  topic: z.string().min(1).max(200),
  numQuestions: z.number().int().min(1).max(10).default(3),
  sessionId: z.string().uuid().optional(),
});

// ── Helper: log AI usage ────────────────────────────────────
async function logUsage(userId: string, orgId: string, type: string, prompt: string, tokens: number, sessionId?: string) {
  await db.insert(aiLogs).values({ userId, organizationId: orgId, type, prompt, tokensUsed: tokens, sessionId: sessionId || null }).catch(() => {});
}

// ── POST /ai/lesson-plan ─────────────────────────────────────
router.post("/lesson-plan", requireAuth, requireRole("owner", "admin", "tutor"), validate(lessonPlanSchema), async (req: any, res, next) => {
  try {
    const { topic, subject, gradeLevel, durationMinutes, sessionId } = req.body;
    const prompt = `Create a detailed ${durationMinutes}-minute lesson plan for teaching "${topic}" in ${subject}${gradeLevel ? ` for grade ${gradeLevel}` : ""}. Include: learning objectives, required materials, introduction (5 min), main content with activities, practice exercises, and summary. Format in clear sections.`;

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    const stream = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: "You are an expert Indian educator creating structured lesson plans. Be practical, curriculum-aligned, and concise." },
        { role: "user", content: prompt },
      ],
      stream: true,
      max_tokens: 1500,
    });

    let totalTokens = 0;
    for await (const chunk of stream) {
      const text = chunk.choices[0]?.delta?.content || "";
      if (text) res.write(`data: ${JSON.stringify({ text })}\n\n`);
      totalTokens += text.length / 4;
    }
    res.write("data: [DONE]\n\n");
    res.end();

    await logUsage(req.user.userId, req.user.orgId, "lesson_plan", prompt, totalTokens, sessionId);
  } catch (e) { next(e); }
});

// ── POST /ai/generate-quiz ────────────────────────────────────
router.post("/generate-quiz", requireAuth, requireRole("owner", "admin", "tutor"), validate(quizGenSchema), async (req: any, res, next) => {
  try {
    const { topic, subject, numQuestions, difficulty, sessionId } = req.body;
    const prompt = `Generate ${numQuestions} multiple-choice questions about "${topic}" in ${subject}. Difficulty: ${difficulty}. 
Return ONLY valid JSON array with this exact structure:
[{"question":"...","options":["A","B","C","D"],"correctIndex":0,"explanation":"..."}]
No markdown, no extra text — just the JSON array.`;

    const completion = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: "You are an expert educator generating quiz questions. Always return valid JSON only." },
        { role: "user", content: prompt },
      ],
      max_tokens: 2000,
      response_format: { type: "json_object" },
    });

    const raw = completion.choices[0].message.content || "{}";
    let questions;
    try {
      const parsed = JSON.parse(raw);
      questions = Array.isArray(parsed) ? parsed : parsed.questions || [];
    } catch {
      questions = [];
    }

    await logUsage(req.user.userId, req.user.orgId, "quiz_generate", prompt, completion.usage?.total_tokens || 0, sessionId);
    res.json({ questions });
  } catch (e) { next(e); }
});

// ── POST /ai/explain ──────────────────────────────────────────
router.post("/explain", requireAuth, validate(explanationSchema), async (req: any, res, next) => {
  try {
    const { concept, context, sessionId } = req.body;
    const prompt = `Explain "${concept}" ${context ? `in the context of: ${context}` : ""} clearly for a student. Use a simple analogy, then the technical explanation, then a quick example. Keep it under 200 words.`;

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");

    const stream = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: "You are a patient Indian tutor who explains concepts simply and clearly." },
        { role: "user", content: prompt },
      ],
      stream: true,
      max_tokens: 400,
    });

    let totalTokens = 0;
    for await (const chunk of stream) {
      const text = chunk.choices[0]?.delta?.content || "";
      if (text) res.write(`data: ${JSON.stringify({ text })}\n\n`);
      totalTokens += text.length / 4;
    }
    res.write("data: [DONE]\n\n");
    res.end();

    await logUsage(req.user.userId, req.user.orgId, "explanation", prompt, totalTokens, sessionId);
  } catch (e) { next(e); }
});

// ── POST /ai/doubt ────────────────────────────────────────────
router.post("/doubt", requireAuth, validate(doubtSchema), async (req: any, res, next) => {
  try {
    const { question, topic, sessionId } = req.body;
    const prompt = `Student question: "${question}"${topic ? ` (Topic: ${topic})` : ""}. Answer clearly and concisely. If it's a calculation problem, show the steps.`;

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");

    const stream = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: "You are a knowledgeable tutor answering student doubts. Be direct, accurate, and encouraging." },
        { role: "user", content: prompt },
      ],
      stream: true,
      max_tokens: 500,
    });

    let totalTokens = 0;
    for await (const chunk of stream) {
      const text = chunk.choices[0]?.delta?.content || "";
      if (text) res.write(`data: ${JSON.stringify({ text })}\n\n`);
      totalTokens += text.length / 4;
    }
    res.write("data: [DONE]\n\n");
    res.end();

    await logUsage(req.user.userId, req.user.orgId, "doubt_answer", prompt, totalTokens, sessionId);
  } catch (e) { next(e); }
});

// ── POST /ai/practice-questions ───────────────────────────────
router.post("/practice-questions", requireAuth, validate(practiceSchema), async (req: any, res, next) => {
  try {
    const { topic, numQuestions, sessionId } = req.body;
    const prompt = `Generate ${numQuestions} practice questions for "${topic}". Mix of short-answer and problem-solving. Include answer hints. Format clearly numbered.`;

    const completion = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: "You are an expert educator creating practice questions." },
        { role: "user", content: prompt },
      ],
      max_tokens: 800,
    });

    const text = completion.choices[0].message.content || "";
    await logUsage(req.user.userId, req.user.orgId, "practice_questions", prompt, completion.usage?.total_tokens || 0, sessionId);
    res.json({ questions: text });
  } catch (e) { next(e); }
});

// ── GET /ai/usage ─────────────────────────────────────────────
router.get("/usage", requireAuth, requireRole("owner", "admin"), async (req: any, res, next) => {
  try {
    const { count } = await import("drizzle-orm");
    const { eq } = await import("drizzle-orm");
    const rows = await db.select({ count: count(), type: aiLogs.type })
      .from(aiLogs)
      .where(eq(aiLogs.organizationId, req.user.orgId))
      .groupBy(aiLogs.type);
    res.json(rows);
  } catch (e) { next(e); }
});

app.get("/health", (_req, res) => res.json({ service: "ai", status: "ok" }));
app.use("/", router);
app.use(errorHandler);

app.listen(PORT, () => console.log(`[ai-service] running on :${PORT}`));
