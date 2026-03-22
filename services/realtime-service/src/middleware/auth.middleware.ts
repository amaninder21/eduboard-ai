import { Request, Response, NextFunction } from "express";

export interface AuthRequest extends Request {
  user?: { userId: string; role: string; orgId: string };
}

// Each service calls auth-service /verify to validate tokens
// This keeps auth logic in ONE place
export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace("Bearer ", "");
  if (!token) return res.status(401).json({ error: "Authentication required" });

  try {
    const resp = await fetch(`${process.env.AUTH_SERVICE_URL}/verify`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await resp.json() as any;
    if (!data.valid) return res.status(401).json({ error: "Invalid or expired token" });
    req.user = { userId: data.userId, role: data.role, orgId: data.orgId };
    next();
  } catch {
    res.status(503).json({ error: "Auth service unavailable" });
  }
}

export function requireRole(...roles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) return res.status(401).json({ error: "Not authenticated" });
    if (!roles.includes(req.user.role)) return res.status(403).json({ error: "Insufficient permissions" });
    next();
  };
}
