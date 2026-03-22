import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { v4 as uuid } from "uuid";
import { z } from "zod";
import { db } from "../db";
import { users, refreshTokens } from "../db/schema";
import { eq } from "drizzle-orm";
import { validate } from "../middleware/validate.middleware";
import rateLimit from "express-rate-limit";

export const authRouter = Router();

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, message: "Too many attempts" });

const registerSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(8),
  role: z.enum(["owner", "tutor", "student"]).default("student"),
  organizationId: z.string().uuid().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

function signTokens(userId: string, role: string, orgId: string | null) {
  const payload = { sub: userId, role, orgId };
  const accessToken = jwt.sign(payload, process.env.JWT_SECRET!, { expiresIn: "15m" });
  const refreshToken = jwt.sign(payload, process.env.REFRESH_TOKEN_SECRET!, { expiresIn: "7d" });
  return { accessToken, refreshToken };
}

// ── POST /register ──────────────────────────────────────────
authRouter.post("/register", validate(registerSchema), async (req, res, next) => {
  try {
    const { name, email, password, role, organizationId } = req.body;
    const exists = await db.query.users.findFirst({ where: eq(users.email, email) });
    if (exists) return res.status(409).json({ error: "Email already registered" });

    const passwordHash = await bcrypt.hash(password, 12);
    const [user] = await db.insert(users).values({
      id: uuid(), name, email, passwordHash,
      role: role as any,
      organizationId: organizationId || null,
    }).returning();

    const { accessToken, refreshToken } = signTokens(user.id, user.role, user.organizationId);
    await db.insert(refreshTokens).values({
      id: uuid(), userId: user.id, token: refreshToken,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    res.status(201).json({
      user: { id: user.id, name: user.name, email: user.email, role: user.role, organizationId: user.organizationId },
      accessToken,
      refreshToken,
    });
  } catch (err) { next(err); }
});

// ── POST /login ──────────────────────────────────────────────
authRouter.post("/login", loginLimiter, validate(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const user = await db.query.users.findFirst({ where: eq(users.email, email) });
    if (!user || !user.passwordHash) return res.status(401).json({ error: "Invalid credentials" });
    if (!user.isActive) return res.status(403).json({ error: "Account deactivated" });

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) return res.status(401).json({ error: "Invalid credentials" });

    const { accessToken, refreshToken } = signTokens(user.id, user.role, user.organizationId);
    await db.insert(refreshTokens).values({
      id: uuid(), userId: user.id, token: refreshToken,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    res.json({
      user: { id: user.id, name: user.name, email: user.email, role: user.role, organizationId: user.organizationId },
      accessToken,
      refreshToken,
    });
  } catch (err) { next(err); }
});

// ── POST /refresh ────────────────────────────────────────────
authRouter.post("/refresh", async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) return res.status(401).json({ error: "No refresh token" });

    const stored = await db.query.refreshTokens.findFirst({ where: eq(refreshTokens.token, refreshToken) });
    if (!stored || stored.expiresAt < new Date()) return res.status(401).json({ error: "Refresh token expired" });

    const payload = jwt.verify(refreshToken, process.env.REFRESH_TOKEN_SECRET!) as any;
    const user = await db.query.users.findFirst({ where: eq(users.id, payload.sub) });
    if (!user) return res.status(401).json({ error: "User not found" });

    // Rotate refresh token
    await db.delete(refreshTokens).where(eq(refreshTokens.token, refreshToken));
    const tokens = signTokens(user.id, user.role, user.organizationId);
    await db.insert(refreshTokens).values({
      id: uuid(), userId: user.id, token: tokens.refreshToken,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    res.json(tokens);
  } catch (err) { next(err); }
});

// ── POST /logout ─────────────────────────────────────────────
authRouter.post("/logout", async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    if (refreshToken) await db.delete(refreshTokens).where(eq(refreshTokens.token, refreshToken));
    res.json({ success: true });
  } catch (err) { next(err); }
});

// ── GET /verify ──────────────────────────────────────────────
// Called by other services to validate a JWT
authRouter.get("/verify", (req, res) => {
  try {
    const token = req.headers.authorization?.replace("Bearer ", "");
    if (!token) return res.status(401).json({ error: "No token" });
    const payload = jwt.verify(token, process.env.JWT_SECRET!) as any;
    res.json({ valid: true, userId: payload.sub, role: payload.role, orgId: payload.orgId });
  } catch {
    res.status(401).json({ valid: false, error: "Invalid token" });
  }
});
