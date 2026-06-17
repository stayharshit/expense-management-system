import jwt from "jsonwebtoken";
import { Request, Response, NextFunction } from "express";
import { getUserPermissions, getUserWithRoles } from "../lib/prisma.js";

const JWT_SECRET = process.env.JWT_SECRET || "dev-secret";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  department?: string | null;
  managerId?: string | null;
  permissions: string[];
  roles: string[];
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function signToken(userId: string): string {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: "8h" });
}

export async function authenticate(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Authentication required" });
  }

  try {
    const token = header.slice(7);
    const decoded = jwt.verify(token, JWT_SECRET) as { userId: string };
    const user = await getUserWithRoles(decoded.userId);

    if (!user || !user.isActive) {
      return res.status(401).json({ error: "Invalid or inactive user" });
    }

    const permissions = await getUserPermissions(user.id);
    req.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      department: user.department,
      managerId: user.managerId,
      permissions,
      roles: user.roles.map((r) => r.role.name),
    };
    next();
  } catch {
    return res.status(401).json({ error: "Invalid token" });
  }
}

export function requirePermission(...required: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: "Authentication required" });
    }
    const hasAll = required.every((p) => req.user!.permissions.includes(p));
    if (!hasAll) {
      return res.status(403).json({ error: "Insufficient permissions" });
    }
    next();
  };
}

export function requireAnyPermission(...required: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: "Authentication required" });
    }
    const hasAny = required.some((p) => req.user!.permissions.includes(p));
    if (!hasAny) {
      return res.status(403).json({ error: "Insufficient permissions" });
    }
    next();
  };
}
