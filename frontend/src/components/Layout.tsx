import { NavLink, Outlet, Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { hasPermission, PERMS } from "../api";

export default function Layout() {
  const { user, logout } = useAuth();

  if (!user) return <Navigate to="/login" replace />;

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sidebar-brand">ExpenseFlow</div>

        {hasPermission(user, PERMS.SUBMIT) && (
          <NavLink to="/submit" className={({ isActive }) => `sidebar-link${isActive ? " active" : ""}`}>
            Submit Expense
          </NavLink>
        )}

        {hasPermission(user, PERMS.APPROVE) && (
          <NavLink to="/approvals" className={({ isActive }) => `sidebar-link${isActive ? " active" : ""}`}>
            Approvals
          </NavLink>
        )}

        {(hasPermission(user, PERMS.VIEW_OWN) ||
          hasPermission(user, PERMS.VIEW_DEPT) ||
          hasPermission(user, PERMS.VIEW_ALL)) && (
          <NavLink to="/dashboard" className={({ isActive }) => `sidebar-link${isActive ? " active" : ""}`}>
            Dashboard
          </NavLink>
        )}

        {hasPermission(user, PERMS.USER_MANAGE) && (
          <NavLink to="/admin" className={({ isActive }) => `sidebar-link${isActive ? " active" : ""}`}>
            Admin Panel
          </NavLink>
        )}

        <NavLink to="/notifications" className={({ isActive }) => `sidebar-link${isActive ? " active" : ""}`}>
          Notifications
        </NavLink>

        <div className="user-bar">
          <div className="name">{user.name}</div>
          <div className="roles">{user.roles.join(", ")}</div>
          <button className="btn btn-ghost" style={{ marginTop: "0.75rem", width: "100%" }} onClick={logout}>
            Sign out
          </button>
        </div>
      </aside>
      <main className="main-content">
        <Outlet />
      </main>
    </div>
  );
}
