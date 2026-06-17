import { describe, it, expect } from "vitest";
import { PERMISSIONS, ROLE_PERMISSION_MAP } from "./permissions.js";

describe("RBAC configuration", () => {
  it("assigns submit permission to employees", () => {
    expect(ROLE_PERMISSION_MAP.EMPLOYEE).toContain(PERMISSIONS.EXPENSE_SUBMIT);
  });

  it("assigns approve permission to line managers", () => {
    expect(ROLE_PERMISSION_MAP.LINE_MANAGER).toContain(PERMISSIONS.EXPENSE_APPROVE);
  });

  it("grants admin all permissions", () => {
    const adminPerms = ROLE_PERMISSION_MAP.ADMIN;
    expect(adminPerms).toContain(PERMISSIONS.USER_MANAGE);
    expect(adminPerms).toContain(PERMISSIONS.ROLE_MANAGE);
    expect(adminPerms.length).toBe(Object.values(PERMISSIONS).length);
  });
});
