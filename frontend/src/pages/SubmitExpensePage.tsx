import { useEffect, useState } from "react";
import { api, type Category } from "../api";

export default function SubmitExpensePage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().slice(0, 10));
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.getCategories().then((cats) => {
      setCategories(cats.filter((c) => c.isActive));
      if (cats.length) setCategoryId(cats[0].id);
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      await api.submitExpense({
        title,
        description: description || undefined,
        amount: parseFloat(amount),
        categoryId,
        expenseDate: new Date(expenseDate).toISOString(),
      });
      setSuccess("Expense submitted successfully! Your manager has been notified.");
      setTitle("");
      setDescription("");
      setAmount("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>Submit Expense</h1>
        <p>Request reimbursement for travel, food, office items, and more.</p>
      </div>

      <div className="card" style={{ maxWidth: 560 }}>
        {error && <div className="alert alert-error">{error}</div>}
        {success && <div className="alert alert-success">{success}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="title">Title</label>
            <input id="title" value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="e.g. Client lunch" />
          </div>

          <div className="grid-2">
            <div className="form-group">
              <label htmlFor="amount">Amount (USD)</label>
              <input id="amount" type="number" step="0.01" min="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
            </div>
            <div className="form-group">
              <label htmlFor="date">Expense Date</label>
              <input id="date" type="date" value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} required />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="category">Category</label>
            <select id="category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="description">Description (optional)</label>
            <textarea id="description" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Additional details..." />
          </div>

          <button className="btn btn-primary" type="submit" disabled={loading}>
            {loading ? "Submitting..." : "Submit for Approval"}
          </button>
        </form>
      </div>
    </div>
  );
}
