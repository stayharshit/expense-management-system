import { Router } from "express";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma.js";
import { authenticate, requirePermission } from "../middleware/auth.js";
import { PERMISSIONS, ROLE_PERMISSION_MAP } from "../config/permissions.js";
import { eventBus, DOMAIN_EVENTS } from "../events/eventBus.js";

const router = Router();

router.use(authenticate);

// --- Users ---
const createUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().min(1),
  department: z.string().optional(),
  managerId: z.string().optional(),
  roleNames: z.array(z.string()).optional(),
});

router.post("/users", requirePermission(PERMISSIONS.USER_MANAGE), async (req, res) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const existing = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (existing) {
    return res.status(409).json({ error: "Email already exists" });
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  const user = await prisma.user.create({
    data: {
      email: parsed.data.email,
      passwordHash,
      name: parsed.data.name,
      department: parsed.data.department,
      managerId: parsed.data.managerId,
    },
  });

  if (parsed.data.roleNames?.length) {
    const roles = await prisma.role.findMany({ where: { name: { in: parsed.data.roleNames } } });
    for (const role of roles) {
      await prisma.userRole.create({
        data: { userId: user.id, roleId: role.id, assignedBy: req.user!.id },
      });
      eventBus.emitEvent(DOMAIN_EVENTS.ROLE_ASSIGNED, {
        userId: user.id,
        userEmail: user.email,
        roleName: role.name,
        assignedBy: req.user!.id,
      });
    }
  }

  const created = await prisma.user.findUnique({
    where: { id: user.id },
    include: { roles: { include: { role: true } }, manager: { select: { id: true, name: true } } },
  });

  res.status(201).json(created);
});

router.get("/users", requirePermission(PERMISSIONS.USER_MANAGE), async (_req, res) => {
  const users = await prisma.user.findMany({
    include: {
      roles: { include: { role: true } },
      manager: { select: { id: true, name: true } },
    },
    orderBy: { name: "asc" },
  });
  res.json(users);
});

router.patch("/users/:id", requirePermission(PERMISSIONS.USER_MANAGE), async (req, res) => {
  const schema = z.object({
    name: z.string().optional(),
    department: z.string().optional(),
    managerId: z.string().nullable().optional(),
    isActive: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const user = await prisma.user.update({
    where: { id: req.params.id },
    data: parsed.data,
    include: { roles: { include: { role: true } } },
  });
  res.json(user);
});

// --- Roles ---
router.get("/roles", requirePermission(PERMISSIONS.ROLE_MANAGE), async (_req, res) => {
  const roles = await prisma.role.findMany({
    include: {
      permissions: { include: { permission: true } },
      _count: { select: { users: true } },
    },
    orderBy: { name: "asc" },
  });
  res.json(roles);
});

const createRoleSchema = z.object({
  name: z.string().min(1).max(50),
  description: z.string().optional(),
  permissionKeys: z.array(z.string()),
});

router.post("/roles", requirePermission(PERMISSIONS.ROLE_MANAGE), async (req, res) => {
  const parsed = createRoleSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const permissions = await prisma.permission.findMany({
    where: { key: { in: parsed.data.permissionKeys } },
  });

  const role = await prisma.role.create({
    data: {
      name: parsed.data.name.toUpperCase().replace(/\s+/g, "_"),
      description: parsed.data.description,
      isSystem: false,
      permissions: {
        create: permissions.map((p) => ({ permissionId: p.id })),
      },
    },
    include: { permissions: { include: { permission: true } } },
  });

  res.status(201).json(role);
});

router.put("/roles/:id/permissions", requirePermission(PERMISSIONS.ROLE_MANAGE), async (req, res) => {
  const schema = z.object({ permissionKeys: z.array(z.string()) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const role = await prisma.role.findUnique({ where: { id: req.params.id } });
  if (!role) return res.status(404).json({ error: "Role not found" });
  if (role.isSystem) {
    return res.status(400).json({ error: "System roles cannot be modified" });
  }

  const permissions = await prisma.permission.findMany({
    where: { key: { in: parsed.data.permissionKeys } },
  });

  await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
  await prisma.rolePermission.createMany({
    data: permissions.map((p) => ({ roleId: role.id, permissionId: p.id })),
  });

  const updated = await prisma.role.findUnique({
    where: { id: role.id },
    include: { permissions: { include: { permission: true } } },
  });
  res.json(updated);
});

router.post("/users/:userId/roles", requirePermission(PERMISSIONS.ROLE_MANAGE), async (req, res) => {
  const schema = z.object({ roleId: z.string() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const user = await prisma.user.findUnique({ where: { id: req.params.userId } });
  const role = await prisma.role.findUnique({ where: { id: parsed.data.roleId } });
  if (!user || !role) return res.status(404).json({ error: "User or role not found" });

  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: user.id, roleId: role.id } },
    create: { userId: user.id, roleId: role.id, assignedBy: req.user!.id },
    update: { assignedBy: req.user!.id },
  });

  eventBus.emitEvent(DOMAIN_EVENTS.ROLE_ASSIGNED, {
    userId: user.id,
    userEmail: user.email,
    roleName: role.name,
    assignedBy: req.user!.id,
  });

  res.json({ message: "Role assigned" });
});

router.delete("/users/:userId/roles/:roleId", requirePermission(PERMISSIONS.ROLE_MANAGE), async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.params.userId } });
  const role = await prisma.role.findUnique({ where: { id: req.params.roleId } });
  if (!user || !role) return res.status(404).json({ error: "User or role not found" });

  await prisma.userRole.delete({
    where: { userId_roleId: { userId: user.id, roleId: role.id } },
  });

  eventBus.emitEvent(DOMAIN_EVENTS.ROLE_REVOKED, {
    userId: user.id,
    userEmail: user.email,
    roleName: role.name,
    assignedBy: req.user!.id,
  });

  res.json({ message: "Role revoked" });
});

// --- Categories ---
router.get("/categories", async (_req, res) => {
  const categories = await prisma.expenseCategory.findMany({ orderBy: { name: "asc" } });
  res.json(categories);
});

const categorySchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
});

router.post("/categories", requirePermission(PERMISSIONS.CATEGORY_MANAGE), async (req, res) => {
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const category = await prisma.expenseCategory.create({ data: parsed.data });
  res.status(201).json(category);
});

router.patch("/categories/:id", requirePermission(PERMISSIONS.CATEGORY_MANAGE), async (req, res) => {
  const schema = z.object({
    name: z.string().optional(),
    description: z.string().optional(),
    isActive: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const category = await prisma.expenseCategory.update({
    where: { id: req.params.id },
    data: parsed.data,
  });
  res.json(category);
});

// --- Permissions list (for admin UI) ---
router.get("/permissions", requirePermission(PERMISSIONS.ROLE_MANAGE), async (_req, res) => {
  const permissions = await prisma.permission.findMany({ orderBy: { key: "asc" } });
  res.json(permissions);
});

export default router;
