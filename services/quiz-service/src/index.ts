import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import morgan from "morgan";
import { Router } from "express";
import { z } from "zod";
import { db } from "./db";
import { quizzes, quizResponses } from "./db/schema";
import { eq, and } from "drizzle-orm";
import { requireAuth, requireRole } from "./middleware/auth.middleware";
import { validate } from "./middleware/validate.middleware";
import { errorHandler } from "./middleware/error.middleware";
import { publishEvent } from "./events/publisher";

const app = express();
const PORT = process.env.PORT || 4006;

app.use(helmet());
app.use(cors({ origin: "*", credentials: true }));
app.use(morgan("combined"));
app.use(express.json());

const router = Router();

const createQuizSchema = z.object({
  title: z.string().min(1).max(200),
  batchId: z.string().uuid(),
  sessionId: z.string().uuid().optional(),
  questions: z.array(z.object({
    id: z.string(),
    question: z.string().min(1),
    options: z.array(z.string()).min(2).max(6),
    correctIndex: z.number().int().min(0),
    explanation: z.string().optional(),
  })).min(1).max(20),
});

const answerSchema = z.object({
  answers: z.array(z.object({
    questionId: z.string(),
    selectedIndex: z.number().int().min(0),
  })),
});

// ── POST /quizzes ─────────────────────────────────────────────
router.post("/", requireAuth, requireRole("owner", "admin", "tutor"), validate(createQuizSchema), async (req: any, res, next) => {
  try {
    const [quiz] = await db.insert(quizzes).values({
      ...req.body,
      tutorId: req.user.userId,
      organizationId: req.user.orgId,
    }).returning();
    res.status(201).json(quiz);
  } catch (e) { next(e); }
});

// ── GET /quizzes — list for org ───────────────────────────────
router.get("/", requireAuth, async (req: any, res, next) => {
  try {
    const rows = await db.query.quizzes.findMany({ where: eq(quizzes.organizationId, req.user.orgId) });
    res.json(rows);
  } catch (e) { next(e); }
});

// ── GET /quizzes/:id ──────────────────────────────────────────
router.get("/:id", requireAuth, async (req: any, res, next) => {
  try {
    const quiz = await db.query.quizzes.findFirst({ where: eq(quizzes.id, req.params.id) });
    if (!quiz) return res.status(404).json({ error: "Quiz not found" });

    // Students only see questions without correct answers
    const isStudent = req.user.role === "student";
    const safeQuiz = isStudent
      ? { ...quiz, questions: (quiz.questions as any[]).map(({ correctIndex, explanation, ...q }) => q) }
      : quiz;
    res.json(safeQuiz);
  } catch (e) { next(e); }
});

// ── POST /quizzes/:id/activate ────────────────────────────────
router.post("/:id/activate", requireAuth, requireRole("owner", "admin", "tutor"), async (req: any, res, next) => {
  try {
    const [quiz] = await db.update(quizzes).set({ isActive: true }).where(eq(quizzes.id, req.params.id)).returning();
    await publishEvent("quiz.activated", { quizId: quiz.id, sessionId: quiz.sessionId });
    res.json(quiz);
  } catch (e) { next(e); }
});

// ── POST /quizzes/:id/answer ──────────────────────────────────
router.post("/:id/answer", requireAuth, validate(answerSchema), async (req: any, res, next) => {
  try {
    const quiz = await db.query.quizzes.findFirst({ where: eq(quizzes.id, req.params.id) });
    if (!quiz) return res.status(404).json({ error: "Quiz not found" });

    const questions = quiz.questions as any[];
    const { answers } = req.body;

    // Calculate score
    let correct = 0;
    const feedback = answers.map((a: any) => {
      const q = questions.find((q: any) => q.id === a.questionId);
      const isCorrect = q?.correctIndex === a.selectedIndex;
      if (isCorrect) correct++;
      return { questionId: a.questionId, correct: isCorrect, correctIndex: q?.correctIndex, explanation: q?.explanation };
    });

    const score = Math.round((correct / questions.length) * 100);

    // Upsert response
    const existing = await db.query.quizResponses.findFirst({
      where: and(eq(quizResponses.quizId, req.params.id), eq(quizResponses.studentId, req.user.userId)),
    });

    if (existing) {
      await db.update(quizResponses).set({ answers: req.body.answers, score, submittedAt: new Date() })
        .where(eq(quizResponses.id, existing.id));
    } else {
      await db.insert(quizResponses).values({ quizId: req.params.id, studentId: req.user.userId, answers: req.body.answers, score });
    }

    res.json({ score, correct, total: questions.length, feedback });
  } catch (e) { next(e); }
});

// ── GET /quizzes/:id/results ──────────────────────────────────
router.get("/:id/results", requireAuth, requireRole("owner", "admin", "tutor"), async (req: any, res, next) => {
  try {
    const responses = await db.query.quizResponses.findMany({ where: eq(quizResponses.quizId, req.params.id) });
    const avg = responses.length ? Math.round(responses.reduce((s, r) => s + (r.score || 0), 0) / responses.length) : 0;
    res.json({ responses, averageScore: avg, totalResponses: responses.length });
  } catch (e) { next(e); }
});

// ── DELETE /quizzes/:id ───────────────────────────────────────
router.delete("/:id", requireAuth, requireRole("owner", "admin", "tutor"), async (req: any, res, next) => {
  try {
    await db.update(quizzes).set({ isActive: false }).where(eq(quizzes.id, req.params.id));
    res.json({ deactivated: true });
  } catch (e) { next(e); }
});

app.get("/health", (_req, res) => res.json({ service: "quiz", status: "ok" }));
app.use("/", router);
app.use(errorHandler);

app.listen(PORT, () => console.log(`[quiz-service] running on :${PORT}`));
