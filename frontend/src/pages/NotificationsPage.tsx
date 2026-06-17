import { useEffect, useState } from "react";
import { api, type Notification } from "../api";

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    api.getNotifications()
      .then(setNotifications)
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const markRead = async (id: string) => {
    await api.markNotificationRead(id);
    load();
  };

  return (
    <div>
      <div className="page-header">
        <h1>Notifications</h1>
        <p>In-app alerts from the event-driven notification service.</p>
      </div>

      <div className="card">
        {loading ? (
          <p style={{ color: "var(--text-muted)" }}>Loading...</p>
        ) : notifications.length === 0 ? (
          <p style={{ color: "var(--text-muted)" }}>No notifications yet.</p>
        ) : (
          notifications.map((n) => (
            <div
              key={n.id}
              style={{
                padding: "1rem",
                borderBottom: "1px solid var(--border)",
                opacity: n.isRead ? 0.6 : 1,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <strong>{n.title}</strong>
                  {!n.isRead && <span className="notification-dot" />}
                  <p style={{ color: "var(--text-muted)", fontSize: "0.9rem", marginTop: "0.25rem" }}>{n.message}</p>
                  <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "0.35rem" }}>
                    {new Date(n.createdAt).toLocaleString()} · {n.type}
                  </div>
                </div>
                {!n.isRead && (
                  <button className="btn btn-ghost" onClick={() => markRead(n.id)}>Mark read</button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
