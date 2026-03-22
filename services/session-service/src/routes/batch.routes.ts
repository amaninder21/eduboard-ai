import { Router } from "express";
import { z } from "zod";
import { db } from "../db";
import { batches, subjects, enrollments } from "../db/schema";
import { eq, and } from "drizzle-orm";
import { requireAuth, requireRole } from "../middleware/auth.middleware";
import { validate } from "../middleware/validate.middleware";

export const batchRouter = Router();

const batchSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().optional(),
  subjectId: z.string().uuid(),
  maxStudents: z.number().int().min(1).max(200).default(30),
});

const subjectSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().optional(),
});

// ── Subjects ────────────────────────────────────────────────
batchRouter.get("/subjects", requireAuth, async (req: any, res, next) => {
  try {
    const rows = await db.query.subjects.findMany({ where: eq(subjects.organizationId, req.user.orgId) });
    res.json(rows);
  } catch (e) { next(e); }
});

batchRouter.post("/subjects", requireAuth, requireRole("owner", "admin"), validate(subjectSchema), async (req: any, res, next) => {
  try {
    const [subject] = await db.insert(subjects).values({ ...req.body, organizationId: req.user.orgId }).returning();
    res.status(201).json(subject);
  } catch (e) { next(e); }
});

// ── Batches ──────────────────────────────────────────────────
batchRouter.get("/", requireAuth, async (req: any, res, next) => {
  try {
    const rows = await db.query.batches.findMany({
      where: and(eq(batches.organizationId, req.user.orgId), eq(batches.isActive, true)),
    });
    res.json(rows);
  } catch (e) { next(e); }
});

batchRouter.get("/:id", requireAuth, async (req: any, res, next) => {
  try {
    const batch = await db.query.batches.findFirst({
      where: and(eq(batches.id, req.params.id), eq(batches.organizationId, req.user.orgId)),
    });
    if (!batch) return res.status(404).json({ error: "Batch not found" });
    res.json(batch);
  } catch (e) { next(e); }
});

batchRouter.post("/", requireAuth, requireRole("owner", "admin", "tutor"), validate(batchSchema), async (req: any, res, next) => {
  try {
    const [batch] = await db.insert(batches).values({
      ...req.body,
      tutorId: req.user.userId,
      organizationId: req.user.orgId,
    }).returning();
    res.status(201).json(batch);
  } catch (e) { next(e); }
});

batchRouter.delete("/:id", requireAuth, requireRole("owner", "admin"), async (req: any, res, next) => {
  try {
    await db.update(batches).set({ isActive: false }).where(eq(batches.id, req.params.id));
    res.json({ deactivated: true });
  } catch (e) { next(e); }
});

// ── Enrollments ──────────────────────────────────────────────
batchRouter.post("/:id/enroll", requireAuth, requireRole("owner", "admin", "tutor"), async (req: any, res, next) => {
  try {
    const { studentId } = req.body;
    await db.insert(enrollments).values({ batchId: req.params.id, studentId }).onConflictDoNothing();
    res.json({ enrolled: true });
  } catch (e) { next(e); }
});

batchRouter.delete("/:id/enroll/:studentId", requireAuth, requireRole("owner", "admin", "tutor"), async (req: any, res, next) => {
  try {
    await db.delete(enrollments).where(
      and(eq(enrollments.batchId, req.params.id), eq(enrollments.studentId, req.params.studentId))
    );
    res.json({ removed: true });
  } catch (e) { next(e); }
});

batchRouter.get("/:id/students", requireAuth, async (req: any, res, next) => {
  try {
    const rows = await db.query.enrollments.findMany({ where: eq(enrollments.batchId, req.params.id) });
    res.json(rows);
  } catch (e) { next(e); }
});
