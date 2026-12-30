# Shalora AI

Autonomous AI Business Operations Platform.

## Overview

Shalora AI is an AI-powered business operations assistant designed initially for electronics retail shops.

It understands natural-language instructions, creates execution plans, uses authorized business tools, performs multi-step operations and verifies execution results.

## Technology Stack

- React 19 + TypeScript + Vite (frontend)
- Tailwind CSS v4 (styling)
- React Router DOM (client-side routing)
- Lucide React (icons)
- Recharts (charts)
- React Markdown / Remark GFM (markdown rendering)
- Axios (HTTP client)
- Node.js + Express.js (backend API)
- MongoDB / Mongoose (database)
- Groq SDK (LLM inference via OpenAI-compatible endpoint)
- BullMQ + Redis (forecast queues and scheduled jobs)
- JWT (access & refresh tokens), Argon2 (password hashing)
- Zod (runtime validation)
- Helmet, CORS, Morgan (security and logging)
- Vitest + Supertest + MongoDB Memory Server (backend testing)
- n8n (automation webhooks and workflows)
- Docker (containerization)

## Project Structure

```
businesspilot-ai/
├── client/                 # Frontend application (React, Vite, TypeScript, Tailwind)
│   ├── src/
│   │   ├── components/     # Reusable UI components, layout, permission guards
│   │   ├── pages/          # Dashboard, Assistant, Inventory, Orders, Customers, etc.
│   │   ├── context/        # AuthContext, PermissionContext
│   │   ├── hooks/          # React hooks
│   │   ├── services/       # API service layer (auth, inventory, orders, AI, etc.)
│   │   ├── config/         # Navigation and permission config
│   │   ├── routes/         # ProtectedRoute wrapper
│   │   ├── types/          # TypeScript type definitions
│   │   ├── utils/          # Utility functions
│   │   ├── App.tsx
│   │   ├── index.css
│   │   └── main.tsx
│   ├── package.json
│   ├── vite.config.ts
│   └── index.html
├── server/                 # Backend application (Node, Express, TypeScript)
│   ├── src/
│   │   ├── app.ts          # Express app setup and route mounting
│   │   ├── server.ts       # Entry point, DB connection, schedulers
│   │   ├── config/         # Database, Groq, permissions configuration
│   │   ├── middleware/     # Auth, business access, permission middleware
│   │   ├── models/         # Mongoose models (User, Business, Product, Order, etc.)
│   │   ├── modules/        # Feature modules
│   │   │   ├── auth/                 # Authentication (register, login, tokens)
│   │   │   ├── ai/                   # AI chat, agent tasks, tools, planning, execution, memory, monitoring
│   │   │   ├── inventory/            # Product inventory management
│   │   │   ├── orders/               # Order management
│   │   │   ├── customers/            # Customer management
│   │   │   ├── employees/            # Employee/membership management
│   │   │   ├── approvals/            # Approval workflow requests
│   │   │   ├── automation/           # n8n webhooks and business events
│   │   │   ├── business-intelligence/# Analytics, forecasting, recommendations, anomaly detection
│   │   │   └── reports/              # Business reports
│   │   ├── types/          # TypeScript type definitions
│   │   └── utils/          # Error handling, permissions, token utilities
│   ├── tests/              # RBAC, authorization, and phase tests
│   ├── package.json
│   ├── tsconfig.json
│   └── vitest.config.mts
├── automation/             # n8n workflow JSON definitions
│   └── workflows/
│       ├── 01-low-stock-alert.json
│       ├── 02-new-order-notification.json
│       ├── 03-payment-recorded-notification.json
│       ├── 04-approval-request-notification.json
│       ├── 05-daily-sales-summary.json
│       └── 06-pending-payment-reminder.json
├── docs/                   # Project documentation (currently empty)
└── README.md
```

## Core Features

### AI Assistant

- Natural-language chat interface powered by Groq (Llama/GPT-OSS models)
- Tool-using AI agent that queries real business data (inventory, orders, customers, sales)
- Multi-step autonomous agent with planning and execution
- Role-based tool authorization — tools are gated by user permissions
- Approval-based mutations: stock adjustments and order status changes create approval requests rather than mutating data directly
- AI activity logging with status tracking (success, failed, pending)
- Business memory context for grounded responses

Available AI tools:
- `get_low_stock_products` — Find products at or below their low-stock threshold
- `get_inventory_products` — Browse/search inventory products
- `search_customers` — Search customers by name, email, or phone
- `get_recent_orders` — Retrieve recent orders
- `get_sales_summary` — Get paid revenue and order count summary
- `get_business_intelligence` — Grounded business overview (sales, inventory, customers, forecast, recommendations, anomalies)
- `request_stock_adjustment` — Create a stock adjustment approval request (does not change stock until approved)
- `request_order_status_change` — Create an order status change approval request (pending → confirmed → completed)

### Inventory Management

- Full CRUD for products (name, SKU, category, brand, prices, quantity, low-stock threshold)
- Low-stock detection and alerts
- Stock adjustment via approval workflow

### Order Management

- Order creation, viewing, and status transitions (pending → confirmed → completed)
- Payment status tracking (unpaid, partially paid, paid)
- Order status changes via approval workflow

### Customer Management

- Customer CRUD (name, email, phone, address)
- Customer search and insights
- Inactive customer detection

### Employee & Membership Management

- Role-based access control (RBAC)
- Roles: Owner, Admin, Manager, Inventory Staff, Cashier
- Granular permissions per role
- Permission overrides on memberships
- Employee invitation, role updates, suspension

### Approvals

- Approval requests for stock adjustments and order status changes
- Approve/reject/dismiss workflow
- Owner and admin can review and act on pending approvals

### Business Intelligence & Analytics

- Sales analytics (revenue, order counts, period filtering)
- Top products and slow-moving products
- Inventory intelligence and reorder suggestions
- Customer insights and inactive customer detection
- Product demand forecasting (daily/monthly granularity)
- Monthly sales forecasting
- Forecast history tracking
- AI-generated recommendations (open, accepted, rejected, dismissed)
- Anomaly detection with acknowledge/resolve workflow
- Business intelligence overview dashboard

### Automation & n8n

- Signed webhook ingestion (HMAC-SHA256 verification via `X-Shalora-Signature`)
- Business event types:
  - `low_stock_alert`
  - `new_order`
  - `payment_recorded`
  - `approval_requested`
  - `daily_sales_summary`
  - `pending_payment_reminder`
- Event deduplication to prevent duplicate notifications
- Delivery to n8n webhook URL with signed payloads
- Pre-built n8n workflows in `automation/workflows/`

### Forecast Scheduling (BullMQ + Redis)

When `REDIS_URL` is configured, the backend starts BullMQ forecast queues:

- Product-demand forecasts: daily at 02:00 UTC
- Monthly revenue forecasts: first day of each month at 03:00 UTC
- Forecast accuracy evaluation: daily at 04:00 UTC

Schedules use stable BullMQ scheduler IDs, retry failed jobs up to five times with exponential backoff, and store job outcomes in MongoDB `ForecastJobExecution` records.

Without `REDIS_URL`, the API starts with forecasting schedules disabled and logs a warning; manual forecast endpoints remain available.

### Monitoring Scheduler

- Background monitoring scheduler started on server boot
- Periodic checks for business conditions (configurable interval)

## API Endpoints

### Authentication (`/api/v1/auth`)
- `POST /register` — Register a new user and business
- `POST /login` — Authenticate and receive access/refresh tokens
- `POST /refresh` — Refresh access token
- `POST /logout` — Logout

### Health (`/api/v1`)
- `GET /` — Welcome message
- `GET /api/v1/health` — Health check
- `GET /api/v1/business/me` — Verify business access and permissions (auth required)

### AI (`/api/v1/ai`)
- `POST /chat` — Send a message to the AI assistant (auth required)
- `GET /activity` — Get recent AI activities (auth + `dashboard.view` permission)

### Agent (`/api/v1/ai`)
- Agent task creation, listing, and execution endpoints

### Inventory (`/api/v1/inventory`)
- Product CRUD and low-stock queries (permission-gated)

### Orders (`/api/v1/orders`)
- Order CRUD and status change requests (permission-gated)

### Customers (`/api/v1/customers`)
- Customer CRUD and search (permission-gated)

### Employees (`/api/v1/employees`)
- Employee/membership management (permission-gated)

### Approvals (`/api/v1/approvals`)
- Approval request CRUD and review actions (permission-gated)

### Automation (`/api/v1/automation`)
- `POST /webhook` — Signed n8n webhook ingestion (no JWT required)
- `GET /events` — List automation events
- `GET /pending-payments` — Find pending payments
- `POST /daily-summary` — Emit daily sales summary
- `POST /pending-payments` — Emit pending payment reminder

### Business Intelligence (`/api/v1/intelligence`)
- `GET /overview` — Business intelligence overview
- `POST /generate` — Generate full intelligence (recommendations, anomalies, forecast)
- `GET /sales` — Sales analytics
- `GET /sales/top-products` — Top products
- `GET /sales/slow-moving` — Slow-moving products
- `GET /inventory` — Inventory intelligence
- `GET /inventory/reorders` — Reorder suggestions
- `GET /customers` — Customer insights
- `GET /customers/inactive` — Inactive customers
- `GET /forecasts/products` — Product demand forecasts
- `GET /forecasts/product` — Single product forecast
- `GET /forecasts/monthly` — Monthly sales forecast
- `GET /forecasts/history` — Forecast history
- `POST /forecasts/generate` — Generate forecasts
- `GET /recommendations` — List recommendations
- `GET /recommendations/summary` — Recommendation summary
- `POST /recommendations/generate` — Generate recommendations
- `GET /recommendations/:id` — Get recommendation by ID
- `POST /recommendations/:id/review` — Review (accept/reject/dismiss) recommendation
- `GET /anomalies` — List anomalies
- `POST /anomalies/detect` — Detect anomalies
- `POST /anomalies/:id/acknowledge` — Acknowledge anomaly
- `POST /anomalies/:id/resolve` — Resolve anomaly

### Reports (`/api/v1/reports`)
- Report endpoints (permission-gated)

## Roles & Permissions

Roles: `owner`, `admin`, `manager`, `inventory_staff`, `cashier`

Key permissions include:
- `dashboard.view`, `inventory.view/create/update/delete/adjust_stock`
- `customers.view/create/update/delete`
- `orders.view/create/update_status/cancel`
- `payments.view/record/refund`
- `reports.view`
- `analytics.view`, `forecasts.view`, `customer_insights.view`
- `recommendations.view/manage`, `anomalies.view/manage`
- `approvals.view/approve/reject`
- `employees.view/invite/update_role/suspend/manage_permissions`
- `settings.view/update`

Owner has all permissions. Admin has all except `employees.manage_permissions`. Manager, inventory_staff, and cashier have scoped permission sets.

## Environment Variables

### Server (`server/.env`)

| Variable | Description | Example |
|---|---|---|
| `PORT` | Server port | `5000` |
| `NODE_ENV` | Environment | `development` |
| `CLIENT_URL` | Frontend URL for CORS | `http://localhost:5173` |
| `MONGODB_URI` | MongoDB connection string | `mongodb://localhost:27017/shalora` |
| `GROQ_API_KEY` | Groq API key | `gsk_...` |
| `GROQ_MODEL` | LLM model | `openai/gpt-oss-20b` |
| `JWT_ACCESS_SECRET` | Access token signing secret | `...` |
| `JWT_REFRESH_SECRET` | Refresh token signing secret | `...` |
| `N8N_WEBHOOK_URL` | n8n webhook URL | `https://n8n.example.com/webhook/...` |
| `N8N_WEBHOOK_SECRET` | n8n webhook HMAC secret | `...` |
| `AGENT_MAX_STEPS` | Max agent planning steps | `10` |
| `AGENT_MAX_TOOL_CALLS` | Max agent tool calls | `10` |
| `AGENT_MAX_DURATION_MS` | Max agent duration (ms) | `30000` |
| `AGENT_MAX_RETRIES` | Max agent retries | `1` |
| `MONITORING_INTERVAL_MINUTES` | Monitoring interval | `...` |
| `PAYMENT_OVERDUE_DAYS` | Days before payment overdue | `7` |
| `REDIS_URL` | Redis connection for BullMQ | `redis://localhost:6379` |

Copy `server/.env.example` to `server/.env` and fill in your values.

### Client (`client/.env`)

Configure Vite environment variables as needed (prefixed with `VITE_`).

## Getting Started

### Prerequisites

- Node.js (v20+)
- MongoDB (local or Atlas)
- Redis (optional, for forecast scheduling)
- Groq API key
- n8n instance (optional, for automation webhooks)

### Backend Setup

```bash
cd server
cp .env.example .env
# Edit .env with your configuration
npm install
npm run dev       # Development (tsx watch)
npm run build     # TypeScript compile
npm start         # Production (node dist/server.js)
```

### Backend Tests

```bash
cd server
npm test              # Run all tests (RBAC + authorization)
npm run test:rbac     # Run RBAC tests
npm run test:authorization  # Run authorization tests (vitest)
```

### Frontend Setup

```bash
cd client
npm install
npm run dev       # Development (Vite, port 5173)
npm run build     # Production build
npm run preview   # Preview production build
npm run lint      # Run oxlint
```

### n8n Workflows

Import the JSON files from `automation/workflows/` into your n8n instance:

1. `01-low-stock-alert.json`
2. `02-new-order-notification.json`
3. `03-payment-recorded-notification.json`
4. `04-approval-request-notification.json`
5. `05-daily-sales-summary.json`
6. `06-pending-payment-reminder.json`

Configure the `N8N_WEBHOOK_URL` and `N8N_WEBHOOK_SECRET` in the server `.env` to match your n8n webhook settings.

## Project Status

Phase 1 - Project Initialization

## License

ISC