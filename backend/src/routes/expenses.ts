import { Router } from "express";
import { z } from "zod";
import { ExpenseStatus, Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { authenticate, requirePermission, requireAnyPermission } from "../middleware/auth.js";
import { PERMISSIONS } from "../config/permissions.js";
import { eventBus, DOMAIN_EVENTS } from "../events/eventBus.js";

const router = Router();

const submitSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().optional(),
  amount: z.number().positive(),
  currency: z.string().default("USD"),
  categoryId: z.string(),
  expenseDate: z.string().datetime().or(z.string().regex(/^\d{4}-\d{2}-\d{2}/)),
});

const reviewSchema = z.object({
  note: z.string().optional(),
});

async function buildExpenseFilter(user: Express.Request["user"]): Promise<Prisma.ExpenseWhereInput> {
  if (!user) return { id: "impossible" };

  if (user.permissions.includes(PERMISSIONS.EXPENSE_VIEW_ALL)) {
    return {};
  }

  if (user.permissions.includes(PERMISSIONS.EXPENSE_VIEW_DEPARTMENT) && user.department) {
    return {
      submittedBy: { department: user.department },
    };
  }

  if (user.permissions.includes(PERMISSIONS.EXPENSE_VIEW_OWN)) {
    return { submittedById: user.id };
  }

  return { id: "impossible" };
}

router.use(authenticate);

router.post("/", requirePermission(PERMISSIONS.EXPENSE_SUBMIT), async (req, res) => {
  const parsed = submitSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const category = await prisma.expenseCategory.findFirst({
    where: { id: parsed.data.categoryId, isActive: true },
  });
  if (!category) {
    return res.status(400).json({ error: "Invalid category" });
  }

  const expense = await prisma.expense.create({
    data: {
      title: parsed.data.title,
      description: parsed.data.description,
      amount: parsed.data.amount,
      currency: parsed.data.currency,
      categoryId: parsed.data.categoryId,
      expenseDate: new Date(parsed.data.expenseDate),
      submittedById: req.user!.id,
    },
    include: {
      category: true,
      submittedBy: { select: { id: true, name: true, email: true, managerId: true } },
    },
  });

  eventBus.emitEvent(DOMAIN_EVENTS.EXPENSE_SUBMITTED, {
    expenseId: expense.id,
    submitterId: expense.submittedById,
    submitterName: expense.submittedBy.name,
    managerId: expense.submittedBy.managerId,
    amount: expense.amount,
    title: expense.title,
  });

  res.status(201).json(expense);
});

router.get(
  "/",
  requireAnyPermission(
    PERMISSIONS.EXPENSE_VIEW_OWN,
    PERMISSIONS.EXPENSE_VIEW_DEPARTMENT,
    PERMISSIONS.EXPENSE_VIEW_ALL
  ),
  async (req, res) => {
    const { status, categoryId, from, to, submitterId } = req.query;
    const baseFilter = await buildExpenseFilter(req.user);

    const where: Prisma.ExpenseWhereInput = {
      ...baseFilter,
      ...(status && { status: status as ExpenseStatus }),
      ...(categoryId && { categoryId: String(categoryId) }),
      ...(submitterId && { submittedById: String(submitterId) }),
      ...(from || to
        ? {
            expenseDate: {
              ...(from && { gte: new Date(String(from)) }),
              ...(to && { lte: new Date(String(to)) }),
            },
          }
        : {}),
    };

    const expenses = await prisma.expense.findMany({
      where,
      include: {
        category: true,
        submittedBy: { select: { id: true, name: true, email: true, department: true } },
        reviewedBy: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    res.json(expenses);
  }
);

router.get("/pending-approval", requirePermission(PERMISSIONS.EXPENSE_APPROVE), async (req, res) => {
  const pending = await prisma.expense.findMany({
    where: {
      status: ExpenseStatus.PENDING,
      submittedBy: { managerId: req.user!.id },
    },
    include: {
      category: true,
      submittedBy: { select: { id: true, name: true, email: true, department: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  res.json(pending);
});

router.get("/:id", requireAnyPermission(
  PERMISSIONS.EXPENSE_VIEW_OWN,
  PERMISSIONS.EXPENSE_VIEW_DEPARTMENT,
  PERMISSIONS.EXPENSE_VIEW_ALL
), async (req, res) => {
  const baseFilter = await buildExpenseFilter(req.user);
  const expense = await prisma.expense.findFirst({
    where: { id: req.params.id, ...baseFilter },
    include: {
      category: true,
      submittedBy: { select: { id: true, name: true, email: true, department: true } },
      reviewedBy: { select: { id: true, name: true } },
    },
  });

  if (!expense) {
    return res.status(404).json({ error: "Expense not found" });
  }
  res.json(expense);
});

router.post("/:id/approve", requirePermission(PERMISSIONS.EXPENSE_APPROVE), async (req, res) => {
  const parsed = reviewSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const expense = await prisma.expense.findFirst({
    where: {
      id: req.params.id,
      status: ExpenseStatus.PENDING,
      submittedBy: { managerId: req.user!.id },
    },
    include: { submittedBy: true },
  });

  if (!expense) {
    return res.status(404).json({ error: "Expense not found or not pending your approval" });
  }

  const updated = await prisma.expense.update({
    where: { id: expense.id },
    data: {
      status: ExpenseStatus.APPROVED,
      reviewedById: req.user!.id,
      reviewNote: parsed.data.note,
    },
    include: {
      category: true,
      submittedBy: { select: { id: true, name: true } },
      reviewedBy: { select: { id: true, name: true } },
    },
  });

  eventBus.emitEvent(DOMAIN_EVENTS.EXPENSE_APPROVED, {
    expenseId: updated.id,
    submitterId: updated.submittedById,
    submitterName: updated.submittedBy.name,
    amount: updated.amount,
    title: updated.title,
    reviewerId: req.user!.id,
    reviewerName: req.user!.name,
    reviewNote: parsed.data.note,
  });

  res.json(updated);
});

router.post("/:id/reject", requirePermission(PERMISSIONS.EXPENSE_APPROVE), async (req, res) => {
  const parsed = reviewSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  if (!parsed.data.note?.trim()) {
    return res.status(400).json({ error: "Rejection reason is required" });
  }

  const expense = await prisma.expense.findFirst({
    where: {
      id: req.params.id,
      status: ExpenseStatus.PENDING,
      submittedBy: { managerId: req.user!.id },
    },
    include: { submittedBy: true },
  });

  if (!expense) {
    return res.status(404).json({ error: "Expense not found or not pending your approval" });
  }

  const updated = await prisma.expense.update({
    where: { id: expense.id },
    data: {
      status: ExpenseStatus.REJECTED,
      reviewedById: req.user!.id,
      reviewNote: parsed.data.note,
    },
    include: {
      category: true,
      submittedBy: { select: { id: true, name: true } },
      reviewedBy: { select: { id: true, name: true } },
    },
  });

  eventBus.emitEvent(DOMAIN_EVENTS.EXPENSE_REJECTED, {
    expenseId: updated.id,
    submitterId: updated.submittedById,
    submitterName: updated.submittedBy.name,
    amount: updated.amount,
    title: updated.title,
    reviewerId: req.user!.id,
    reviewerName: req.user!.name,
    reviewNote: parsed.data.note,
  });

  res.json(updated);
});

export default router;
