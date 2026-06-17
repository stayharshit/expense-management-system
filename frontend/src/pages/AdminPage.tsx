import { useEffect, useState } from "react";
import { api, type AdminUser, type Role, type Permission, type Category, type EmailLog } from "../api";

export default function AdminPage() {
  const [tab, setTab] = useState<"users" | "roles" | "categories" | "emails">("users");
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [emails, setEmails] = useState<EmailLog[]>([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // New user form
  const [newUser, setNewUser] = useState({ email: "", password: "", name: "", department: "", roleNames: ["EMPLOYEE"] });
  // New role form
  const [newRole, setNewRole] = useState({ name: "", description: "", permissionKeys: [] as string[] });
  // New category form
  const [newCategory, setNewCategory] = useState({ name: "", description: "" });

  const load = async () => {
    try {
      const [u, r, p, c] = await Promise.all([
        api.getUsers(),
        api.getRoles(),
        api.getPermissions(),
        api.getCategories(),
      ]);
      setUsers(u);
      setRoles(r);
      setPermissions(p);
      setCategories(c);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load admin data");
    }
  };

  useEffect(() => { load(); }, []);

  const loadEmails = () => {
    api.getEmailLogs().then(setEmails).catch((e) => setError(e.message));
  };

  useEffect(() => {
    if (tab === "emails") loadEmails();
  }, [tab]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    try {
      await api.createUser({
        ...newUser,
        roleNames: newUser.roleNames,
      });
      setSuccess("User created successfully");
      setNewUser({ email: "", password: "", name: "", department: "", roleNames: ["EMPLOYEE"] });
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create user");
    }
  };

  const handleAssignRole = async (userId: string, roleId: string) => {
    try {
      await api.assignRole(userId, roleId);
      setSuccess("Role assigned — notification sent");
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to assign role");
    }
  };

  const handleRevokeRole = async (userId: string, roleId: string) => {
    try {
      await api.revokeRole(userId, roleId);
      setSuccess("Role revoked");
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to revoke role");
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createRole(newRole);
      setSuccess("Custom role created");
      setNewRole({ name: "", description: "", permissionKeys: [] });
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create role");
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createCategory(newCategory);
      setSuccess("Category created");
      setNewCategory({ name: "", description: "" });
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create category");
    }
  };

  const tabs = [
    { id: "users" as const, label: "Users" },
    { id: "roles" as const, label: "Roles & Permissions" },
    { id: "categories" as const, label: "Categories" },
    { id: "emails" as const, label: "Email Log (Simulation)" },
  ];

  return (
    <div>
      <div className="page-header">
        <h1>Admin Panel</h1>
        <p>Onboard users, assign roles, manage permissions and expense categories.</p>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="actions" style={{ marginBottom: "1.5rem" }}>
        {tabs.map((t) => (
          <button
            key={t.id}
            className={`btn ${tab === t.id ? "btn-primary" : "btn-ghost"}`}
            onClick={() => { setTab(t.id); setError(""); setSuccess(""); }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "users" && (
        <>
          <div className="card" style={{ marginBottom: "1rem" }}>
            <h3 style={{ marginBottom: "1rem" }}>Onboard New User</h3>
            <form onSubmit={handleCreateUser}>
              <div className="grid-2">
                <div className="form-group">
                  <label>Name</label>
                  <input value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} required />
                </div>
                <div className="form-group">
                  <label>Email</label>
                  <input type="email" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} required />
                </div>
                <div className="form-group">
                  <label>Password</label>
                  <input type="password" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} required minLength={6} />
                </div>
                <div className="form-group">
                  <label>Department</label>
                  <input value={newUser.department} onChange={(e) => setNewUser({ ...newUser, department: e.target.value })} />
                </div>
              </div>
              <div className="form-group">
                <label>Initial Role</label>
                <select value={newUser.roleNames[0]} onChange={(e) => setNewUser({ ...newUser, roleNames: [e.target.value] })}>
                  {roles.map((r) => (
                    <option key={r.id} value={r.name}>{r.name}</option>
                  ))}
                </select>
              </div>
              <button className="btn btn-primary" type="submit">Create User</button>
            </form>
          </div>

          <div className="card">
            <h3 style={{ marginBottom: "1rem" }}>All Users</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Department</th>
                    <th>Roles</th>
                    <th>Assign Role</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td>{u.name}</td>
                      <td>{u.email}</td>
                      <td>{u.department ?? "—"}</td>
                      <td>
                        {u.roles.map((r) => (
                          <span key={r.role.id} className="badge badge-approved" style={{ marginRight: "0.25rem" }}>
                            {r.role.name}
                            <button
                              style={{ marginLeft: "0.35rem", background: "none", border: "none", color: "inherit", cursor: "pointer", fontSize: "0.7rem" }}
                              onClick={() => handleRevokeRole(u.id, r.role.id)}
                              title="Revoke"
                            >×</button>
                          </span>
                        ))}
                      </td>
                      <td>
                        <select
                          defaultValue=""
                          onChange={(e) => {
                            if (e.target.value) {
                              handleAssignRole(u.id, e.target.value);
                              e.target.value = "";
                            }
                          }}
                        >
                          <option value="">+ Add role</option>
                          {roles.filter((r) => !u.roles.some((ur) => ur.role.id === r.id)).map((r) => (
                            <option key={r.id} value={r.id}>{r.name}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {tab === "roles" && (
        <>
          <div className="card" style={{ marginBottom: "1rem" }}>
            <h3 style={{ marginBottom: "1rem" }}>Create Custom Role</h3>
            <form onSubmit={handleCreateRole}>
              <div className="grid-2">
                <div className="form-group">
                  <label>Role Name</label>
                  <input value={newRole.name} onChange={(e) => setNewRole({ ...newRole, name: e.target.value })} placeholder="e.g. AUDITOR" required />
                </div>
                <div className="form-group">
                  <label>Description</label>
                  <input value={newRole.description} onChange={(e) => setNewRole({ ...newRole, description: e.target.value })} />
                </div>
              </div>
              <div className="form-group">
                <label>Permissions</label>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                  {permissions.map((p) => (
                    <label key={p.id} style={{ display: "flex", alignItems: "center", gap: "0.35rem", fontSize: "0.85rem" }}>
                      <input
                        type="checkbox"
                        checked={newRole.permissionKeys.includes(p.key)}
                        onChange={(e) => {
                          const keys = e.target.checked
                            ? [...newRole.permissionKeys, p.key]
                            : newRole.permissionKeys.filter((k) => k !== p.key);
                          setNewRole({ ...newRole, permissionKeys: keys });
                        }}
                      />
                      {p.key}
                    </label>
                  ))}
                </div>
              </div>
              <button className="btn btn-primary" type="submit">Create Role</button>
            </form>
          </div>

          <div className="card">
            <h3 style={{ marginBottom: "1rem" }}>Existing Roles</h3>
            {roles.map((r) => (
              <div key={r.id} style={{ marginBottom: "1rem", paddingBottom: "1rem", borderBottom: "1px solid var(--border)" }}>
                <strong>{r.name}</strong>
                {r.isSystem && <span className="badge badge-pending" style={{ marginLeft: "0.5rem" }}>System</span>}
                <div style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginTop: "0.25rem" }}>
                  {r.description} · {r._count?.users ?? 0} users
                </div>
                <div style={{ marginTop: "0.5rem", fontSize: "0.8rem" }}>
                  {r.permissions.map((p) => p.permission.key).join(", ")}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === "categories" && (
        <>
          <div className="card" style={{ marginBottom: "1rem" }}>
            <h3 style={{ marginBottom: "1rem" }}>Add Category</h3>
            <form onSubmit={handleCreateCategory}>
              <div className="grid-2">
                <div className="form-group">
                  <label>Name</label>
                  <input value={newCategory.name} onChange={(e) => setNewCategory({ ...newCategory, name: e.target.value })} required />
                </div>
                <div className="form-group">
                  <label>Description</label>
                  <input value={newCategory.description} onChange={(e) => setNewCategory({ ...newCategory, description: e.target.value })} />
                </div>
              </div>
              <button className="btn btn-primary" type="submit">Add Category</button>
            </form>
          </div>

          <div className="card">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Description</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {categories.map((c) => (
                    <tr key={c.id}>
                      <td>{c.name}</td>
                      <td>{c.description ?? "—"}</td>
                      <td><span className={`badge ${c.isActive ? "badge-approved" : "badge-rejected"}`}>{c.isActive ? "Active" : "Inactive"}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {tab === "emails" && (
        <div className="card">
          <p style={{ color: "var(--text-muted)", marginBottom: "1rem", fontSize: "0.9rem" }}>
            Simulated email notifications triggered by domain events (submission, approval, rejection, role changes).
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>To</th>
                  <th>Subject</th>
                  <th>Event</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {emails.map((em) => (
                  <tr key={em.id}>
                    <td>{em.to}</td>
                    <td>{em.subject}</td>
                    <td><code style={{ fontSize: "0.75rem" }}>{em.eventType}</code></td>
                    <td>{new Date(em.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
