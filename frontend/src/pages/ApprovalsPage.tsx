import { useEffect, useState } from "react";
import { api, type Expense } from "../api";

function StatusBadge({ status }: { status: string }) {
  const cls = status === "PENDING" ? "badge-pending" : status === "APPROVED" ? "badge-approved" : "badge-rejected";
  return <span className={`badge ${cls}`}>{status}</span>;
}

export default function ApprovalsPage() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionId, setActionId] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const load = () => {
    setLoading(true);
    api.getPendingApprovals()
      .then(setExpenses)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleApprove = async (id: string) => {
    try {
      await api.approveExpense(id, note || undefined);
      setNote("");
      setActionId(null);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Approval failed");
    }
  };

  const handleReject = async (id: string) => {
    if (!note.trim()) {
      setError("Please provide a rejection reason");
      return;
    }
    try {
      await api.rejectExpense(id, note);
      setNote("");
      setActionId(null);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Rejection failed");
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>Approval Workflow</h1>
        <p>Review and approve expense requests from your direct reports.</p>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        {loading ? (
          <p style={{ color: "var(--text-muted)" }}>Loading pending approvals...</p>
        ) : expenses.length === 0 ? (
          <p style={{ color: "var(--text-muted)" }}>No expenses pending your approval.</p>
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
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((e) => (
                  <tr key={e.id}>
                    <td>
                      <div>{e.submittedBy.name}</div>
                      <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>{e.submittedBy.department}</div>
                    </td>
                    <td>
                      <div>{e.title}</div>
                      {e.description && <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>{e.description}</div>}
                    </td>
                    <td>{e.category.name}</td>
                    <td>${e.amount.toFixed(2)}</td>
                    <td>{new Date(e.expenseDate).toLocaleDateString()}</td>
                    <td><StatusBadge status={e.status} /></td>
                    <td>
                      {actionId === e.id ? (
                        <div style={{ minWidth: 200 }}>
                          <textarea
                            rows={2}
                            placeholder="Note (required for rejection)"
                            value={note}
                            onChange={(ev) => setNote(ev.target.value)}
                            style={{ width: "100%", marginBottom: "0.5rem", padding: "0.4rem", background: "var(--bg)", border: "1px solid var(--border)", borderRadius: "6px", color: "var(--text)" }}
                          />
                          <div className="actions">
                            <button className="btn btn-success" onClick={() => handleApprove(e.id)}>Approve</button>
                            <button className="btn btn-danger" onClick={() => handleReject(e.id)}>Reject</button>
                            <button className="btn btn-ghost" onClick={() => { setActionId(null); setNote(""); }}>Cancel</button>
                          </div>
                        </div>
                      ) : (
                        <button className="btn btn-primary" onClick={() => setActionId(e.id)}>Review</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
