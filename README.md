# Expense Management System

A **role-based, event-driven** expense reimbursement platform built for employee submissions, manager approvals, reporting dashboards, and admin management.

## Features

- **Employees** submit travel, food, office, and other expense claims
- **Line managers** approve or reject direct reports' expenses
- **Reporting roles** (Finance, HR, CA, CEO, CTO) view expenses scoped by permissions
- **Admins** onboard users, assign/revoke roles, create custom roles, manage categories
- **Event-driven notifications** — in-app alerts + simulated email on submit, approve, reject, role changes
- **Report exports** — CSV and PDF (individual and grouped)

## Tech Stack

| Layer | Technologies |
|-------|-------------|
| Frontend | React 19, TypeScript, Vite, React Router |
| Backend | Node.js, Express 5, TypeScript, Prisma |
| Database | SQLite (dev) — swap to PostgreSQL for production |
| Auth | JWT + bcrypt |
| Events | In-process EventEmitter → Notification handlers |

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for diagrams, RBAC matrix, and design rationale.

## Prerequisites

- **Node.js** 18+ (20+ recommended)
- **npm** 9+

## Quick Start

### 1. Backend

```bash
cd backend
npm install
npx prisma db push
npm run db:seed
npm run dev
```

API runs at **http://localhost:3001**

### 2. Frontend (new terminal)

```bash
cd frontend
npm install
npm run dev
```

UI runs at **http://localhost:5173**

### 3. Login

All demo accounts use password: **`password123`**

| Email | Role |
|-------|------|
| `alice@company.com` | Employee |
| `bob@company.com` | Employee |
| `manager@company.com` | Line Manager |
| `finance@company.com` | Finance |
| `hr@company.com` | HR |
| `ceo@company.com` | CEO |
| `admin@company.com` | Admin |

## Demo Walkthrough

1. **Submit expense** — Log in as `alice@company.com` → Submit Expense → fill form → submit  
   → Manager receives notification + simulated email (view as admin in Admin → Email Log)

2. **Approve expense** — Log in as `manager@company.com` → Approvals → Review → Approve/Reject  
   → Employee gets notification + email

3. **Reporting** — Log in as `finance@company.com` → Dashboard → view all expenses, export CSV/PDF

4. **Admin** — Log in as `admin@company.com` → Admin Panel → create user, assign roles, add categories

## Running Tests

```bash
cd backend
npm test
```

Tests cover RBAC permission configuration.

## API Overview

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/login` | Authenticate |
| GET | `/api/auth/me` | Current user + permissions |
| POST | `/api/expenses` | Submit expense |
| GET | `/api/expenses` | List (permission-scoped) |
| GET | `/api/expenses/pending-approval` | Manager queue |
| POST | `/api/expenses/:id/approve` | Approve |
| POST | `/api/expenses/:id/reject` | Reject |
| GET | `/api/reports/summary` | Aggregated stats |
| GET | `/api/reports/export` | CSV/PDF export (`?format=csv\|pdf`) |
| GET/POST | `/api/admin/users` | User management |
| GET/POST | `/api/admin/roles` | Role management |
| GET/POST | `/api/admin/categories` | Category management |
| GET | `/api/notifications` | In-app notifications |
| GET | `/api/notifications/emails` | Simulated email log (admin) |

## Project Structure

```
├── backend/
│   ├── prisma/          # Schema, migrations, seed
│   └── src/
│       ├── config/      # RBAC permissions
│       ├── events/      # Event bus
│       ├── middleware/  # Auth + permission guards
│       ├── routes/      # REST endpoints
│       └── services/    # Notification handlers
├── frontend/
│   └── src/
│       ├── pages/       # Submit, Approvals, Dashboard, Admin
│       ├── components/  # Layout
│       └── api.ts       # API client
└── docs/
    └── ARCHITECTURE.md  # 2–4 page architecture doc
```

## Environment Variables

**backend/.env**

```
DATABASE_URL="file:./dev.db"
JWT_SECRET="your-secret-here"
PORT=3001
```

## Interview Talking Points

1. **Why modular monolith?** — Fast to demo; clear module boundaries; event bus is the seam for extracting services later.
2. **Why permission-based RBAC?** — Custom roles without code changes; easier to audit than role-name string checks.
3. **Why in-process events?** — Shows event-driven thinking; `EmailLog` table proves side effects; production path is outbox + queue.
4. **Defense in depth** — UI hides nav by permission; API enforces every action; managers scoped to direct reports.

## License

MIT — built as an interview assignment demonstration.
