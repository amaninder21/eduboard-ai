import { Router } from "express";
import { z } from "zod";
import { db } from "../db";
import { liveSessions, sessionAttendees } from "../db/schema";
import { eq, and, desc } from "drizzle-orm";
import { requireAuth, requireRole } from "../middleware/auth.middleware";
import { validate } from "../middleware/validate.middleware";
import { publishEvent } from "../events/publisher";

export const sessionRouter = Router();

const createSessionSchema = z.object({
  title: z.string().min(1).max(200),
  batchId: z.string().uuid(),
  scheduledAt: z.string().datetime().optional(),
  notes: z.string().optional(),
});

const updateSnapshotSchema = z.object({
  snapshot: z.unknown(),
});

// GET /sessions — list org sessions
sessionRouter.get("/", requireAuth, async (req: any, res, next) => {
  try {
    const rows = await db.query.liveSessions.findMany({
      where: eq(liveSessions.organizationId, req.user.orgId),
      orderBy: [desc(liveSessions.createdAt)],
      limit: 50,
    });
    res.json(rows);
  } catch (e) { next(e); }
});

// GET /sessions/:id
sessionRouter.get("/:id", requireAuth, async (req: any, res, next) => {
  try {
    const session = await db.query.liveSessions.findFirst({
      where: and(
        eq(liveSessions.id, req.params.id),
        eq(liveSessions.organizationId, req.user.orgId)
      ),
    });
    if (!session) return res.status(404).json({ error: "Session not found" });
    res.json(session);
  } catch (e) { next(e); }
});

// POST /sessions — create session (tutors+)
sessionRouter.post("/", requireAuth, requireRole("owner", "admin", "tutor"), validate(createSessionSchema), async (req: any, res, next) => {
  try {
    const [session] = await db.insert(liveSessions).values({
      ...req.body,
      tutorId: req.user.userId,
      organizationId: req.user.orgId,
      status: "scheduled",
    }).returning();
    await publishEvent("session.created", { sessionId: session.id, orgId: req.user.orgId });
    res.status(201).json(session);
  } catch (e) { next(e); }
});

// PATCH /sessions/:id/start
sessionRouter.patch("/:id/start", requireAuth, requireRole("owner", "admin", "tutor"), async (req: any, res, next) => {
  try {
    const [session] = await db.update(liveSessions)
      .set({ status: "live", startedAt: new Date() })
      .where(and(eq(liveSessions.id, req.params.id), eq(liveSessions.tutorId, req.user.userId)))
      .returning();
    if (!session) return res.status(404).json({ error: "Session not found" });
    await publishEvent("session.started", { sessionId: session.id, orgId: req.user.orgId });
    res.json(session);
  } catch (e) { next(e); }
});

// PATCH /sessions/:id/end
sessionRouter.patch("/:id/end", requireAuth, requireRole("owner", "admin", "tutor"), async (req: any, res, next) => {
  try {
    const existing = await db.query.liveSessions.findFirst({ where: eq(liveSessions.id, req.params.id) });
    if (!existing) return res.status(404).json({ error: "Session not found" });
    const durationSeconds = existing.startedAt ? Math.floor((Date.now() - existing.startedAt.getTime()) / 1000) : 0;
    const [session] = await db.update(liveSessions)
      .set({ status: "ended", endedAt: new Date(), durationSeconds })
      .where(eq(liveSessions.id, req.params.id))
      .returning();
    await publishEvent("session.ended", { sessionId: session.id, orgId: req.user.orgId, durationSeconds });
    res.json(session);
  } catch (e) { next(e); }
});

// PATCH /sessions/:id/snapshot — save whiteboard state
sessionRouter.patch("/:id/snapshot", requireAuth, validate(updateSnapshotSchema), async (req: any, res, next) => {
  try {
    await db.update(liveSessions)
      .set({ whiteboardSnapshot: req.body.snapshot })
      .where(eq(liveSessions.id, req.params.id));
    res.json({ saved: true });
  } catch (e) { next(e); }
});

// POST /sessions/:id/join — log attendee
sessionRouter.post("/:id/join", requireAuth, async (req: any, res, next) => {
  try {
    await db.insert(sessionAttendees).values({
      sessionId: req.params.id,
      userId: req.user.userId,
    }).onConflictDoNothing();
    res.json({ joined: true });
  } catch (e) { next(e); }
});

// POST /sessions/:id/leave — mark leave time
sessionRouter.post("/:id/leave", requireAuth, async (req: any, res, next) => {
  try {
    await db.update(sessionAttendees)
      .set({ leftAt: new Date() })
      .where(and(
        eq(sessionAttendees.sessionId, req.params.id),
        eq(sessionAttendees.userId, req.user.userId)
      ));
    res.json({ left: true });
  } catch (e) { next(e); }
});

// DELETE /sessions/:id
sessionRouter.delete("/:id", requireAuth, requireRole("owner", "admin"), async (req: any, res, next) => {
  try {
    await db.update(liveSessions)
      .set({ status: "cancelled" })
      .where(eq(liveSessions.id, req.params.id));
    res.json({ cancelled: true });
  } catch (e) { next(e); }
});
