import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import morgan from "morgan";
import { Router } from "express";
import { z } from "zod";
import { db } from "./db";
import { users, organizations } from "./db/schema";
import { eq, and } from "drizzle-orm";
import { requireAuth, requireRole } from "./middleware/auth.middleware";
import { validate } from "./middleware/validate.middleware";
import { errorHandler } from "./middleware/error.middleware";

const app = express();
const PORT = process.env.PORT || 4002;

app.use(helmet());
app.use(cors({ origin: "*", credentials: true }));
app.use(morgan("combined"));
app.use(express.json());

const router = Router();

// ── Organizations ─────────────────────────────────────────────
router.post("/orgs", validate(z.object({
  name: z.string().min(2).max(100),
  slug: z.string().min(2).max(50).regex(/^[a-z0-9-]+$/),
})), async (req, res, next) => {
  try {
    const [org] = await db.insert(organizations).values({
      ...req.body,
      plan: "trial",
      trialEndsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    }).returning();
    res.status(201).json(org);
  } catch (e: any) {
    if (e.code === "23505") return res.status(409).json({ error: "Slug already taken" });
    next(e);
  }
});

router.get("/orgs/:id", requireAuth, async (req: any, res, next) => {
  try {
    const org = await db.query.organizations.findFirst({ where: eq(organizations.id, req.params.id) });
    if (!org) return res.status(404).json({ error: "Organization not found" });
    res.json(org);
  } catch (e) { next(e); }
});

router.patch("/orgs/:id", requireAuth, requireRole("owner", "admin"), async (req: any, res, next) => {
  try {
    const { name, logo } = req.body;
    const [org] = await db.update(organizations).set({ name, logo, updatedAt: new Date() })
      .where(eq(organizations.id, req.params.id)).returning();
    res.json(org);
  } catch (e) { next(e); }
});

// ── Users ─────────────────────────────────────────────────────
router.get("/users", requireAuth, requireRole("owner", "admin"), async (req: any, res, next) => {
  try {
    const rows = await db.query.users.findMany({ where: eq(users.organizationId, req.user.orgId) });
    const safe = rows.map(({ passwordHash, ...u }) => u);
    res.json(safe);
  } catch (e) { next(e); }
});

router.get("/users/me", requireAuth, async (req: any, res, next) => {
  try {
    const user = await db.query.users.findFirst({ where: eq(users.id, req.user.userId) });
    if (!user) return res.status(404).json({ error: "User not found" });
    const { passwordHash, ...safe } = user;
    res.json(safe);
  } catch (e) { next(e); }
});

router.patch("/users/me", requireAuth, validate(z.object({
  name: z.string().min(2).max(100).optional(),
  image: z.string().url().optional(),
})), async (req: any, res, next) => {
  try {
    const [user] = await db.update(users).set({ ...req.body, updatedAt: new Date() })
      .where(eq(users.id, req.user.userId)).returning();
    const { passwordHash, ...safe } = user;
    res.json(safe);
  } catch (e) { next(e); }
});

router.patch("/users/:id/role", requireAuth, requireRole("owner", "admin"), validate(z.object({
  role: z.enum(["admin", "tutor", "student"]),
})), async (req: any, res, next) => {
  try {
    const [user] = await db.update(users).set({ role: req.body.role, updatedAt: new Date() })
      .where(and(eq(users.id, req.params.id), eq(users.organizationId, req.user.orgId))).returning();
    if (!user) return res.status(404).json({ error: "User not found" });
    const { passwordHash, ...safe } = user;
    res.json(safe);
  } catch (e) { next(e); }
});

router.delete("/users/:id", requireAuth, requireRole("owner", "admin"), async (req: any, res, next) => {
  try {
    await db.update(users).set({ isActive: false, updatedAt: new Date() })
      .where(and(eq(users.id, req.params.id), eq(users.organizationId, req.user.orgId)));
    res.json({ deactivated: true });
  } catch (e) { next(e); }
});

app.get("/health", (_req, res) => res.json({ service: "user", status: "ok" }));
app.use("/", router);
app.use(errorHandler);

app.listen(PORT, () => console.log(`[user-service] running on :${PORT}`));
