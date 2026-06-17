import { PrismaClient } from "@prisma/client";
import { eventBus, DOMAIN_EVENTS, ExpenseEventPayload, RoleEventPayload } from "../events/eventBus.js";
import { NotificationType } from "@prisma/client";

const prisma = new PrismaClient();

async function simulateEmail(to: string, subject: string, body: string, eventType: string) {
  await prisma.emailLog.create({
    data: { to, subject, body, eventType },
  });
  console.log(`[Email Simulation] To: ${to} | Subject: ${subject}`);
}

async function createNotification(
  userId: string,
  type: NotificationType,
  title: string,
  message: string,
  metadata?: Record<string, unknown>
) {
  await prisma.notification.create({
    data: {
      userId,
      type,
      title,
      message,
      metadata: metadata ? JSON.stringify(metadata) : null,
    },
  });
}

export function registerNotificationHandlers(): void {
  eventBus.on(DOMAIN_EVENTS.EXPENSE_SUBMITTED, async (payload: ExpenseEventPayload) => {
    const submitter = await prisma.user.findUnique({ where: { id: payload.submitterId } });
    if (!submitter) return;

    await createNotification(
      payload.submitterId,
      NotificationType.EXPENSE_SUBMITTED,
      "Expense Submitted",
      `Your expense "${payload.title}" ($${payload.amount}) has been submitted for approval.`,
      { expenseId: payload.expenseId }
    );

    await simulateEmail(
      submitter.email,
      "Expense Submitted",
      `Hi ${submitter.name},\n\nYour expense request "${payload.title}" for $${payload.amount} has been submitted and is pending manager approval.`,
      DOMAIN_EVENTS.EXPENSE_SUBMITTED
    );

    if (payload.managerId) {
      const manager = await prisma.user.findUnique({ where: { id: payload.managerId } });
      if (manager) {
        await createNotification(
          manager.id,
          NotificationType.EXPENSE_SUBMITTED,
          "New Expense Pending Approval",
          `${payload.submitterName} submitted "${payload.title}" ($${payload.amount}) for your review.`,
          { expenseId: payload.expenseId }
        );

        await simulateEmail(
          manager.email,
          "Expense Pending Your Approval",
          `Hi ${manager.name},\n\n${payload.submitterName} has submitted an expense "${payload.title}" for $${payload.amount}. Please review it in the expense management portal.`,
          DOMAIN_EVENTS.EXPENSE_SUBMITTED
        );
      }
    }
  });

  eventBus.on(DOMAIN_EVENTS.EXPENSE_APPROVED, async (payload: ExpenseEventPayload) => {
    const submitter = await prisma.user.findUnique({ where: { id: payload.submitterId } });
    if (!submitter) return;

    await createNotification(
      payload.submitterId,
      NotificationType.EXPENSE_APPROVED,
      "Expense Approved",
      `Your expense "${payload.title}" has been approved by ${payload.reviewerName}.`,
      { expenseId: payload.expenseId }
    );

    await simulateEmail(
      submitter.email,
      "Expense Approved",
      `Hi ${submitter.name},\n\nGreat news! Your expense "${payload.title}" ($${payload.amount}) has been approved.\n\nReviewer note: ${payload.reviewNote || "N/A"}`,
      DOMAIN_EVENTS.EXPENSE_APPROVED
    );
  });

  eventBus.on(DOMAIN_EVENTS.EXPENSE_REJECTED, async (payload: ExpenseEventPayload) => {
    const submitter = await prisma.user.findUnique({ where: { id: payload.submitterId } });
    if (!submitter) return;

    await createNotification(
      payload.submitterId,
      NotificationType.EXPENSE_REJECTED,
      "Expense Rejected",
      `Your expense "${payload.title}" was rejected. Reason: ${payload.reviewNote || "No reason provided"}.`,
      { expenseId: payload.expenseId }
    );

    await simulateEmail(
      submitter.email,
      "Expense Rejected",
      `Hi ${submitter.name},\n\nYour expense "${payload.title}" ($${payload.amount}) was rejected.\n\nReason: ${payload.reviewNote || "No reason provided"}`,
      DOMAIN_EVENTS.EXPENSE_REJECTED
    );
  });

  eventBus.on(DOMAIN_EVENTS.ROLE_ASSIGNED, async (payload: RoleEventPayload) => {
    await createNotification(
      payload.userId,
      NotificationType.ROLE_ASSIGNED,
      "Role Assigned",
      `You have been assigned the role: ${payload.roleName}.`,
      { roleName: payload.roleName }
    );

    await simulateEmail(
      payload.userEmail,
      "Role Assignment Notification",
      `Your account has been granted the "${payload.roleName}" role. New permissions may now be available in the portal.`,
      DOMAIN_EVENTS.ROLE_ASSIGNED
    );
  });

  eventBus.on(DOMAIN_EVENTS.ROLE_REVOKED, async (payload: RoleEventPayload) => {
    await createNotification(
      payload.userId,
      NotificationType.ROLE_REVOKED,
      "Role Revoked",
      `The role "${payload.roleName}" has been removed from your account.`,
      { roleName: payload.roleName }
    );

    await simulateEmail(
      payload.userEmail,
      "Role Revocation Notification",
      `The "${payload.roleName}" role has been removed from your account. Contact your administrator if you believe this is an error.`,
      DOMAIN_EVENTS.ROLE_REVOKED
    );
  });
}
