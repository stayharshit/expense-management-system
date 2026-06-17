const API_BASE = "/api";

export interface User {
  id: string;
  email: string;
  name: string;
  department?: string | null;
  roles: string[];
  permissions: string[];
  manager?: { id: string; name: string } | null;
}

export interface Expense {
  id: string;
  title: string;
  description?: string | null;
  amount: number;
  currency: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  expenseDate: string;
  reviewNote?: string | null;
  category: { id: string; name: string };
  submittedBy: { id: string; name: string; email: string; department?: string | null };
  reviewedBy?: { id: string; name: string } | null;
}

export interface Category {
  id: string;
  name: string;
  description?: string | null;
  isActive: boolean;
}

export interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface ReportSummary {
  totalAmount: number;
  totalCount: number;
  byStatus: { status: string; count: number; amount: number }[];
  byCategory: { categoryId: string; categoryName: string; count: number; amount: number }[];
}

function getToken(): string | null {
  return localStorage.getItem("token");
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  if (res.status === 401) {
    localStorage.removeItem("token");
    window.location.href = "/login";
    throw new Error("Unauthorized");
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(typeof err.error === "string" ? err.error : JSON.stringify(err.error));
  }

  const contentType = res.headers.get("content-type");
  if (contentType?.includes("application/json")) {
    return res.json();
  }
  return res as unknown as T;
}

export const api = {
  login: (email: string, password: string) =>
    request<{ token: string; user: User }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  me: () => request<User>("/auth/me"),

  getExpenses: (params?: Record<string, string>) => {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    return request<Expense[]>(`/expenses${qs}`);
  },

  getPendingApprovals: () => request<Expense[]>("/expenses/pending-approval"),

  submitExpense: (data: {
    title: string;
    description?: string;
    amount: number;
    categoryId: string;
    expenseDate: string;
  }) =>
    request<Expense>("/expenses", { method: "POST", body: JSON.stringify(data) }),

  approveExpense: (id: string, note?: string) =>
    request<Expense>(`/expenses/${id}/approve`, {
      method: "POST",
      body: JSON.stringify({ note }),
    }),

  rejectExpense: (id: string, note: string) =>
    request<Expense>(`/expenses/${id}/reject`, {
      method: "POST",
      body: JSON.stringify({ note }),
    }),

  getCategories: () => request<Category[]>("/admin/categories"),

  getReportSummary: (params?: Record<string, string>) => {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    return request<ReportSummary>(`/reports/summary${qs}`);
  },

  exportReport: (params?: Record<string, string>) => {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    const token = getToken();
    return fetch(`${API_BASE}/reports/export${qs}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  },

  getNotifications: () => request<Notification[]>("/notifications"),

  markNotificationRead: (id: string) =>
    request(`/notifications/${id}/read`, { method: "PATCH" }),

  getUsers: () => request<AdminUser[]>("/admin/users"),
  createUser: (data: CreateUserInput) =>
    request("/admin/users", { method: "POST", body: JSON.stringify(data) }),
  getRoles: () => request<Role[]>("/admin/roles"),
  getPermissions: () => request<Permission[]>("/admin/permissions"),
  assignRole: (userId: string, roleId: string) =>
    request(`/admin/users/${userId}/roles`, {
      method: "POST",
      body: JSON.stringify({ roleId }),
    }),
  revokeRole: (userId: string, roleId: string) =>
    request(`/admin/users/${userId}/roles/${roleId}`, { method: "DELETE" }),
  createRole: (data: { name: string; description?: string; permissionKeys: string[] }) =>
    request("/admin/roles", { method: "POST", body: JSON.stringify(data) }),
  createCategory: (data: { name: string; description?: string }) =>
    request("/admin/categories", { method: "POST", body: JSON.stringify(data) }),
  getEmailLogs: () => request<EmailLog[]>("/notifications/emails"),
};

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  department?: string | null;
  isActive: boolean;
  roles: { role: { id: string; name: string } }[];
  manager?: { id: string; name: string } | null;
}

export interface Role {
  id: string;
  name: string;
  description?: string | null;
  isSystem: boolean;
  permissions: { permission: { id: string; key: string } }[];
  _count?: { users: number };
}

export interface Permission {
  id: string;
  key: string;
  description?: string | null;
}

export interface EmailLog {
  id: string;
  to: string;
  subject: string;
  body: string;
  eventType: string;
  createdAt: string;
}

export interface CreateUserInput {
  email: string;
  password: string;
  name: string;
  department?: string;
  managerId?: string;
  roleNames?: string[];
}

export function hasPermission(user: User | null, perm: string): boolean {
  return user?.permissions?.includes(perm) ?? false;
}

export const PERMS = {
  SUBMIT: "expense:submit",
  APPROVE: "expense:approve",
  VIEW_OWN: "expense:view:own",
  VIEW_DEPT: "expense:view:department",
  VIEW_ALL: "expense:view:all",
  EXPORT: "expense:export",
  USER_MANAGE: "user:manage",
  ROLE_MANAGE: "role:manage",
  CATEGORY_MANAGE: "category:manage",
};
