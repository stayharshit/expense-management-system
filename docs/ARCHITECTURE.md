# Expense Management System — Architecture Document

**Version:** 1.0  
**Author:** Bert-Labs Assignment  
**Date:** June 2025

---

## 1. Executive Summary

This document describes the architecture of a **Role-Based, Event-Driven Expense Management System** built for employee reimbursement workflows. The system enables employees to submit expenses, line managers to approve or reject them, reporting roles (Finance, HR, CA, CEO, CTO) to view data scoped by permissions, and administrators to manage users, roles, and categories.

---

## 2. System Context

```mermaid
C4Context
    title System Context Diagram

    Person(employee, "Employee", "Submits expense claims")
    Person(manager, "Line Manager", "Approves/rejects team expenses")
    Person(reporter, "Reporting Role", "Finance, HR, CA, CEO, CTO")
    Person(admin, "Admin", "Manages users, roles, categories")

    System(ems, "Expense Management System", "RBAC + event-driven backend, React UI")

    employee --> ems
    manager --> ems
    reporter --> ems
    admin --> ems
```

### Key Actors & Capabilities

| Actor | Capabilities |
|-------|-------------|
| Employee | Submit expenses, view own history |
| Line Manager | Approve/reject direct reports' expenses, view department data |
| Finance / CA / CEO / CTO | View all expenses, export reports |
| HR | View department-level expenses |
| Admin | Full user/role/category management |

---

## 3. High-Level Architecture

```mermaid
flowchart TB
    subgraph Client["Presentation Layer"]
        UI[React SPA<br/>Vite + TypeScript]
    end

    subgraph API["Application Layer"]
        REST[Express REST API]
        AUTH[JWT Auth Middleware]
        RBAC[Permission Middleware]
        EVT[In-Process Event Bus]
    end

    subgraph Domain["Domain Services"]
        EXP[Expense Service]
        ADM[Admin Service]
        RPT[Report Service]
        NOTIF[Notification Handler]
    end

    subgraph Data["Data Layer"]
        DB[(SQLite via Prisma)]
        EMAIL[(EmailLog — simulated)]
    end

    UI -->|HTTPS /api| REST
    REST --> AUTH --> RBAC
    REST --> EXP & ADM & RPT
    EXP --> EVT
    ADM --> EVT
    EVT --> NOTIF
    NOTIF --> DB
    NOTIF --> EMAIL
    EXP & ADM & RPT --> DB
```

### Technology Choices & Justification

| Layer | Choice | Rationale |
|-------|--------|-----------|
| Frontend | React 19 + Vite + TypeScript | Industry standard; fast dev server; type safety |
| Backend | Node.js + Express 5 + TypeScript | Unified language with frontend; mature ecosystem |
| ORM | Prisma + SQLite | Schema-as-code, migrations, zero-config local DB |
| Auth | JWT (stateless) | Simple for SPA; scales horizontally in production |
| Events | Node EventEmitter (in-process) | Demonstrates event-driven design without Kafka overhead; easily replaceable |
| Reports | CSV + PDFKit | Meets export requirement without external services |

**Why not microservices for this assignment?**  
A modular monolith with clear boundaries (routes, event bus, notification handler) demonstrates architectural thinking while remaining runnable in minutes. Production would extract the notification consumer to a separate service fed by RabbitMQ/SQS.

---

## 4. Role-Based Access Control (RBAC)

### Permission Model

Permissions are **fine-grained strings** (e.g. `expense:approve`) assigned to **roles**, and users hold one or more roles. This is more flexible than hard-coding role checks in business logic.

```mermaid
erDiagram
    User ||--o{ UserRole : has
    Role ||--o{ UserRole : assigned_to
    Role ||--o{ RolePermission : grants
    Permission ||--o{ RolePermission : included_in
    User ||--o{ Expense : submits
    ExpenseCategory ||--o{ Expense : categorizes
```

### System Roles & Permission Matrix

| Permission | Employee | Line Mgr | HR | Finance/CA | CEO/CTO | Admin |
|------------|:--------:|:--------:|:--:|:----------:|:-------:|:-----:|
| expense:submit | ✓ | ✓ | | | | ✓ |
| expense:approve | | ✓ | | | | ✓ |
| expense:view:own | ✓ | ✓ | | | | ✓ |
| expense:view:department | | ✓ | ✓ | | | ✓ |
| expense:view:all | | | | ✓ | ✓ | ✓ |
| expense:export | | ✓ | ✓ | ✓ | ✓ | ✓ |
| user/role/category:manage | | | | | | ✓ |

**Custom roles** can be created at runtime with arbitrary permission subsets — satisfying the "custom roles" requirement without code changes.

### Data Scoping

Expense list queries apply a **dynamic filter** based on the caller's highest view permission:

1. `expense:view:all` → no filter  
2. `expense:view:department` → filter by submitter's department  
3. `expense:view:own` → filter by `submittedById`

Approval is further restricted: managers only see expenses where `submittedBy.managerId === currentUser.id`.

---

## 5. Event-Driven Notification Architecture

```mermaid
sequenceDiagram
    participant UI as React UI
    participant API as Expense API
    participant DB as Database
    participant Bus as Event Bus
    participant NS as Notification Service
    participant Log as EmailLog

    UI->>API: POST /expenses
    API->>DB: Create expense (PENDING)
    API->>Bus: emit(expense.submitted)
    API-->>UI: 201 Created

    Bus->>NS: handle expense.submitted
    NS->>DB: Create in-app notification (employee)
    NS->>DB: Create in-app notification (manager)
    NS->>Log: Simulate email to employee
    NS->>Log: Simulate email to manager
```

### Domain Events

| Event | Trigger | Recipients |
|-------|---------|------------|
| `expense.submitted` | New expense created | Submitter + line manager |
| `expense.approved` | Manager approves | Submitter |
| `expense.rejected` | Manager rejects | Submitter |
| `role.assigned` | Admin assigns role | Target user |
| `role.revoked` | Admin removes role | Target user |

### Production Evolution Path

```
Current:  API ──emit──▶ EventEmitter ──▶ NotificationHandler ──▶ DB + EmailLog

Production: API ──publish──▶ RabbitMQ/SNS ──▶ Notification Worker ──▶ SendGrid/SES
                              └──▶ Audit Worker
                              └──▶ Analytics Pipeline
```

Decoupling via a message broker provides **at-least-once delivery**, **retry**, and **independent scaling** of notification workers.

---

## 6. API Design

RESTful endpoints grouped by domain:

| Group | Endpoints | Auth |
|-------|-----------|------|
| Auth | `POST /login`, `GET /me` | Public / JWT |
| Expenses | CRUD + approve/reject + pending | Permission-gated |
| Reports | Summary, CSV/PDF export | `expense:export` |
| Admin | Users, roles, categories | `user:manage`, `role:manage`, etc. |
| Notifications | List, mark read, email log | JWT |

Validation uses **Zod** schemas at the route boundary — fail fast with structured errors.

---

## 7. Frontend Architecture

Single-page application with:

- **React Router** — role-aware navigation (sidebar shows only permitted routes)
- **AuthContext** — JWT in localStorage, `/me` on load
- **API client** — centralized fetch wrapper with 401 redirect
- **Pages**: Login, Submit, Approvals, Dashboard, Admin, Notifications

The UI does not embed authorization logic beyond hiding navigation; the **backend enforces all permissions** (defense in depth).

---

## 8. Security Considerations

- Passwords hashed with **bcrypt** (cost factor 10)
- JWT expiry (8 hours); secret via environment variable
- Permission checks on every protected route
- Managers cannot approve expenses outside their reporting line
- System roles cannot have permissions modified (prevents lockout)

**Production additions:** HTTPS, refresh tokens, rate limiting, audit logging, CSRF not applicable for Bearer-token SPA.

---

## 9. Deployment View

```mermaid
flowchart LR
    subgraph Dev["Local Development"]
        FE[Vite :5173]
        BE[Express :3001]
        SQL[(SQLite file)]
    end

    subgraph Prod["Production (Recommended)"]
        CDN[Static CDN]
        LB[Load Balancer]
        API1[API Instance]
        API2[API Instance]
        PG[(PostgreSQL)]
        MQ[Message Queue]
        NW[Notification Worker]
    end

    FE --> BE --> SQL
    CDN --> LB --> API1 & API2 --> PG
    API1 & API2 --> MQ --> NW
```

---

## 10. Trade-offs & Future Work

| Decision | Trade-off | Future improvement |
|----------|-----------|-------------------|
| SQLite | Easy setup; not multi-writer | PostgreSQL + connection pooling |
| In-process events | Lost on crash; no replay | Outbox pattern + message broker |
| JWT in localStorage | XSS risk | HttpOnly cookies + refresh rotation |
| Single monolith | Simpler ops | Extract notification & reporting services |

---

## 11. Conclusion

This architecture delivers a **complete, demonstrable expense management platform** with clear separation between presentation, application, domain events, and persistence. RBAC is implemented as a reusable permission layer rather than ad-hoc role checks. The event bus provides a credible path to production-grade async processing while keeping the assignment runnable locally in under five minutes.
