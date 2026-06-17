import { useEffect, useState } from "react";
import { api, type Expense, type ReportSummary, hasPermission, PERMS } from "../api";
import { useAuth } from "../context/AuthContext";

function StatusBadge({ status }: { status: string }) {
  const cls = status === "PENDING" ? "badge-pending" : status === "APPROVED" ? "badge-approved" : "badge-rejected";
  return <span className={`badge ${cls}`}>{status}</span>;
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = () => {
    setLoading(true);
    const params: Record<string, string> = {};
    if (statusFilter) params.status = statusFilter;

    Promise.all([
      api.getExpenses(params),
      hasPermission(user, PERMS.EXPORT) ? api.getReportSummary(params) : Promise.resolve(null),
    ])
      .then(([exp, sum]) => {
        setExpenses(exp);
        setSummary(sum);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [statusFilter, user]);

  const handleExport = async (format: "csv" | "pdf") => {
    const params: Record<string, string> = { format };
    if (statusFilter) params.status = statusFilter;
    const qs = new URLSearchParams(params).toString();
    const token = localStorage.getItem("token");
    const res = await fetch(`/api/reports/export?${qs}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = format === "pdf" ? "expense-report.pdf" : "expense-report.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <div className="page-header">
        <h1>Reporting Dashboard</h1>
        <p>View expenses based on your role permissions.</p>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {summary && (
        <div className="stats-grid">
          <div className="stat-card">
            <div className="label">Total Amount</div>
            <div className="value">${summary.totalAmount.toFixed(2)}</div>
          </div>
          <div className="stat-card">
            <div className="label">Total Expenses</div>
            <div className="value">{summary.totalCount}</div>
          </div>
          {summary.byStatus.map((s) => (
            <div className="stat-card" key={s.status}>
              <div className="label">{s.status}</div>
              <div className="value">{s.count}</div>
              <div style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>${s.amount.toFixed(2)}</div>
            </div>
          ))}
        </div>
      )}

      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem", flexWrap: "wrap", gap: "0.75rem" }}>
          <div className="form-group" style={{ marginBottom: 0, minWidth: 160 }}>
            <label htmlFor="status">Filter by status</label>
            <select id="status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All</option>
              <option value="PENDING">Pending</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>

          {hasPermission(user, PERMS.EXPORT) && (
            <div className="actions">
              <button className="btn btn-ghost" onClick={() => handleExport("csv")}>Export CSV</button>
              <button className="btn btn-ghost" onClick={() => handleExport("pdf")}>Export PDF</button>
            </div>
          )}
        </div>

        {loading ? (
          <p style={{ color: "var(--text-muted)" }}>Loading...</p>
        ) : expenses.length === 0 ? (
          <p style={{ color: "var(--text-muted)" }}>No expenses found.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Title</th>
                  <th>Category</th>
                  <th>Amount</th>
                  <th>Date</th>
                  <th>Status</th>
                  <th>Reviewed By</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((e) => (
                  <tr key={e.id}>
                    <td>{e.submittedBy.name}</td>
                    <td>{e.title}</td>
                    <td>{e.category.name}</td>
                    <td>${e.amount.toFixed(2)}</td>
                    <td>{new Date(e.expenseDate).toLocaleDateString()}</td>
                    <td><StatusBadge status={e.status} /></td>
                    <td>{e.reviewedBy?.name ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {summary && summary.byCategory.length > 0 && (
        <div className="card">
          <h3 style={{ marginBottom: "1rem" }}>By Category</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Count</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {summary.byCategory.map((c) => (
                  <tr key={c.categoryId}>
                    <td>{c.categoryName}</td>
                    <td>{c.count}</td>
                    <td>${c.amount.toFixed(2)}</td>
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
