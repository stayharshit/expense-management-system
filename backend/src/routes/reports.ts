import { Router } from "express";
import { ExpenseStatus, Prisma } from "@prisma/client";
import PDFDocument from "pdfkit";
import { prisma } from "../lib/prisma.js";
import { authenticate, requirePermission } from "../middleware/auth.js";
import { PERMISSIONS } from "../config/permissions.js";

const router = Router();

async function buildExpenseFilter(user: Express.Request["user"]): Promise<Prisma.ExpenseWhereInput> {
  if (!user) return { id: "impossible" };
  if (user.permissions.includes(PERMISSIONS.EXPENSE_VIEW_ALL)) return {};
  if (user.permissions.includes(PERMISSIONS.EXPENSE_VIEW_DEPARTMENT) && user.department) {
    return { submittedBy: { department: user.department } };
  }
  if (user.permissions.includes(PERMISSIONS.EXPENSE_VIEW_OWN)) {
    return { submittedById: user.id };
  }
  return { id: "impossible" };
}

router.use(authenticate);
router.use(requirePermission(PERMISSIONS.EXPENSE_EXPORT));

router.get("/summary", async (req, res) => {
  const baseFilter = await buildExpenseFilter(req.user);
  const { from, to } = req.query;

  const where: Prisma.ExpenseWhereInput = {
    ...baseFilter,
    ...(from || to
      ? {
          expenseDate: {
            ...(from && { gte: new Date(String(from)) }),
            ...(to && { lte: new Date(String(to)) }),
          },
        }
      : {}),
  };

  const [total, byStatus, byCategory] = await Promise.all([
    prisma.expense.aggregate({ where, _sum: { amount: true }, _count: true }),
    prisma.expense.groupBy({ by: ["status"], where, _sum: { amount: true }, _count: true }),
    prisma.expense.groupBy({
      by: ["categoryId"],
      where,
      _sum: { amount: true },
      _count: true,
    }),
  ]);

  const categories = await prisma.expenseCategory.findMany();
  const categoryMap = Object.fromEntries(categories.map((c) => [c.id, c.name]));

  res.json({
    totalAmount: total._sum.amount ?? 0,
    totalCount: total._count,
    byStatus: byStatus.map((s) => ({
      status: s.status,
      count: s._count,
      amount: s._sum.amount ?? 0,
    })),
    byCategory: byCategory.map((c) => ({
      categoryId: c.categoryId,
      categoryName: categoryMap[c.categoryId] ?? "Unknown",
      count: c._count,
      amount: c._sum.amount ?? 0,
    })),
  });
});

router.get("/export", async (req, res) => {
  const baseFilter = await buildExpenseFilter(req.user);
  const { status, from, to, format } = req.query;

  const where: Prisma.ExpenseWhereInput = {
    ...baseFilter,
    ...(status && { status: status as ExpenseStatus }),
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
      submittedBy: { select: { name: true, email: true, department: true } },
      reviewedBy: { select: { name: true } },
    },
    orderBy: { expenseDate: "desc" },
  });

  if (format === "pdf") {
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'attachment; filename="expense-report.pdf"');

    const doc = new PDFDocument({ margin: 50 });
    doc.pipe(res);
    doc.fontSize(18).text("Expense Report", { align: "center" });
    doc.moveDown();
    doc.fontSize(10).text(`Generated: ${new Date().toISOString()}`);
    doc.text(`Total records: ${expenses.length}`);
    doc.moveDown();

    for (const e of expenses) {
      doc.fontSize(11).text(`${e.title} — $${e.amount.toFixed(2)}`, { continued: false });
      doc.fontSize(9)
        .fillColor("#555")
        .text(
          `Status: ${e.status} | Category: ${e.category.name} | Employee: ${e.submittedBy.name} (${e.submittedBy.department ?? "N/A"}) | Date: ${e.expenseDate.toISOString().slice(0, 10)}`
        );
      doc.fillColor("#000").moveDown(0.5);
    }
    doc.end();
    return;
  }

  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", 'attachment; filename="expense-report.csv"');

  const header = "ID,Title,Amount,Currency,Status,Category,Employee,Department,ExpenseDate,ReviewedBy,ReviewNote\n";
  const rows = expenses
    .map(
      (e) =>
        `"${e.id}","${e.title.replace(/"/g, '""')}",${e.amount},"${e.currency}","${e.status}","${e.category.name}","${e.submittedBy.name}","${e.submittedBy.department ?? ""}","${e.expenseDate.toISOString().slice(0, 10)}","${e.reviewedBy?.name ?? ""}","${(e.reviewNote ?? "").replace(/"/g, '""')}"`
    )
    .join("\n");

  res.send(header + rows);
});

router.get("/export/:id", async (req, res) => {
  const baseFilter = await buildExpenseFilter(req.user);
  const expense = await prisma.expense.findFirst({
    where: { id: req.params.id, ...baseFilter },
    include: {
      category: true,
      submittedBy: { select: { name: true, email: true, department: true } },
      reviewedBy: { select: { name: true } },
    },
  });

  if (!expense) {
    return res.status(404).json({ error: "Expense not found" });
  }

  const { format } = req.query;

  if (format === "pdf") {
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="expense-${expense.id}.pdf"`);

    const doc = new PDFDocument({ margin: 50 });
    doc.pipe(res);
    doc.fontSize(16).text("Expense Detail Report");
    doc.moveDown();
    doc.fontSize(11);
    doc.text(`Title: ${expense.title}`);
    doc.text(`Amount: $${expense.amount.toFixed(2)} ${expense.currency}`);
    doc.text(`Status: ${expense.status}`);
    doc.text(`Category: ${expense.category.name}`);
    doc.text(`Employee: ${expense.submittedBy.name} (${expense.submittedBy.email})`);
    doc.text(`Department: ${expense.submittedBy.department ?? "N/A"}`);
    doc.text(`Expense Date: ${expense.expenseDate.toISOString().slice(0, 10)}`);
    if (expense.description) doc.text(`Description: ${expense.description}`);
    if (expense.reviewedBy) doc.text(`Reviewed By: ${expense.reviewedBy.name}`);
    if (expense.reviewNote) doc.text(`Review Note: ${expense.reviewNote}`);
    doc.end();
    return;
  }

  res.json(expense);
});

export default router;
