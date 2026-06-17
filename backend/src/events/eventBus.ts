import { EventEmitter } from "events";

export const DOMAIN_EVENTS = {
  EXPENSE_SUBMITTED: "expense.submitted",
  EXPENSE_APPROVED: "expense.approved",
  EXPENSE_REJECTED: "expense.rejected",
  ROLE_ASSIGNED: "role.assigned",
  ROLE_REVOKED: "role.revoked",
} as const;

export type DomainEvent = (typeof DOMAIN_EVENTS)[keyof typeof DOMAIN_EVENTS];

export interface ExpenseEventPayload {
  expenseId: string;
  submitterId: string;
  submitterName: string;
  managerId?: string | null;
  amount: number;
  title: string;
  reviewerId?: string;
  reviewerName?: string;
  reviewNote?: string;
}

export interface RoleEventPayload {
  userId: string;
  userEmail: string;
  roleName: string;
  assignedBy?: string;
}

class EventBus extends EventEmitter {
  emitEvent<T>(event: DomainEvent, payload: T): void {
    this.emit(event, payload);
    console.log(`[EventBus] ${event}`, JSON.stringify(payload, null, 0));
  }
}

export const eventBus = new EventBus();
