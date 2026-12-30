<table align="center">
  <tr>
    <td align="center" bgcolor="#0b1020">
      <img src="client/public/image/Shalora%20AI%20Gradient%20Ribbon%20Logo.png" alt="Shalora AI — Business Operations Platform" width="720" />
    </td>
  </tr>
</table>

<p align="center">Autonomous AI Business Operations Platform</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-19-blue?logo=react" alt="React" />
  <img src="https://img.shields.io/badge/TypeScript-Ready-blue?logo=typescript" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-Build-orange?logo=vite" alt="Vite" />
  <img src="https://img.shields.io/badge/Tailwind-CSS%20v4-teal?logo=tailwindcss" alt="Tailwind" />
  <img src="https://img.shields.io/badge/Node.js-Express-green?logo=node.js" alt="Node.js" />
  <img src="https://img.shields.io/badge/MongoDB-Database-green?logo=mongodb" alt="MongoDB" />
  <img src="https://img.shields.io/badge/Groq-API-black?logo=groq" alt="Groq" />
  <img src="https://img.shields.io/badge/BullMQ-Redis-purple?logo=redis" alt="Redis" />
  <img src="https://img.shields.io/badge/n8n-Workflow-blue?logo=n8n" alt="n8n" />
</p>

---

## 👋 Welcome to Shalora AI

**Shalora AI** is an AI-powered business operations assistant built for electronics retail shops. It turns natural-language instructions into real business actions — checking inventory, managing orders, tracking customers, generating forecasts, and more — all through an intelligent chat interface.

Whether you're a shop owner, manager, or cashier, Shalora AI helps you run your business smarter and faster.

---

## ✨ Key Features

### 🧠 AI Assistant

- Chat with your business using plain language
- Real-time inventory, order, customer, and sales lookups
- Multi-step planning and autonomous task execution
- Role-based tool access — users only see what they're allowed to use
- Approval-based mutations: stock changes and order status updates create pending approvals instead of editing data directly

### 📦 Inventory Management

- Add, edit, and track products (name, SKU, category, brand, price, quantity)
- Low-stock detection and smart restock suggestions
- Stock adjustment requests with approval workflow

### 🛒 Order Management

- Create and view orders
- Track payment status (unpaid, partially paid, paid)
- Order status flow: Pending → Confirmed → Completed
- Status changes via approval requests

### 👥 Customer Management

- Customer profiles with name, email, phone, and address
- Smart customer search
- Inactive customer identification

### 👷 Employee & Role Management

- Roles: Owner, Admin, Manager, Inventory Staff, Cashier
- Granular permissions per role
- Employee invites, role updates, and suspensions

### ✅ Approval Workflow

- Stock adjustments and order status changes need approval
- Approve, reject, or dismiss requests
- Full audit trail of who approved what and when

### 📊 Business Intelligence & Analytics

- Sales analytics with period filtering
- Top-selling and slow-moving products
- Inventory intelligence and reorder suggestions
- Customer insights and retention tracking
- Product demand forecasting (daily & monthly)
- AI-generated business recommendations
- Anomaly detection with acknowledge/resolve workflow

### ⚙️ Automation & n8n

- Signed webhook ingestion for n8n workflows
- Business event types: low-stock alerts, new orders, payments, daily summaries, pending payment reminders
- Event deduplication to prevent duplicate notifications
- Pre-built n8n workflows included in `automation/workflows/`

---

## 🏗️ Project Structure

```
businesspilot-ai/
├── 📁 client/              # Frontend (React 19 + TypeScript + Vite + Tailwind)
│   ├── 📁 src/
│   │   ├── 📁 components/  # Reusable UI, layout, permission guards
│   │   ├── 📁 pages/       # Dashboard, Assistant, Inventory, Orders, etc.
│   │   ├── 📁 context/     # Auth & Permission context
│   │   ├── 📁 services/    # API service layer
│   │   ├── 📁 config/      # Navigation & permission config
│   │   ├── 📁 routes/      # Protected route wrapper
│   │   ├── 📁 types/       # TypeScript types
│   │   └── 📄 App.tsx
│   ├── 📄 package.json
│   └── 📄 vite.config.ts
├── 📁 server/              # Backend (Node.js + Express + TypeScript)
│   ├── 📁 src/
│   │   ├── 📁 config/      # Database, Groq, permissions
│   │   ├── 📁 middleware/  # Auth, business access, permissions
│   │   ├── 📁 models/      # Mongoose models
│   │   ├── 📁 modules/     # Feature modules (auth, ai, inventory, orders, etc.)
│   │   └── 📄 server.ts    # Entry point
│   ├── 📁 tests/           # RBAC & authorization tests
│   ├── 📄 package.json
│   └── 📄 tsconfig.json
├── 📁 automation/          # n8n workflow JSON definitions
│   └── 📁 workflows/       # 6 pre-built automation workflows
├── 📁 docs/                # Project documentation
└── 📄 README.md
```

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** v20+
- **MongoDB** (local or Atlas)
- **Redis** (optional — for forecast scheduling)
- **Groq API key** (get one at [groq.com](https://groq.com))
- **n8n instance** (optional — for automation webhooks)

### 1️⃣ Clone the repository

```bash
git clone https://github.com/Deneshkar/businesspilot-ai.git
cd businesspilot-ai
```

### 2️⃣ Backend setup

```bash
cd server
cp .env.example .env
# Edit .env with your configuration
npm install
npm run dev       # Start development server (tsx watch)
npm run build     # Compile TypeScript
npm start         # Run production build
```

### 3️⃣ Frontend setup

```bash
cd client
npm install
npm run dev       # Start Vite dev server (http://localhost:5173)
npm run build     # Production build
npm run preview   # Preview production build
npm run lint      # Run oxlint
```

### 4️⃣ Run tests (backend)

```bash
cd server
npm test              # All tests
npm run test:rbac     # Role-based access control tests
npm run test:authorization  # Authorization tests
```

---

## ⚙️ Configuration

### Server environment variables (`server/.env`)

| Variable               | Description               | Example                               |
| ---------------------- | ------------------------- | ------------------------------------- |
| `PORT`                 | Server port               | `5000`                                |
| `NODE_ENV`             | Environment               | `development`                         |
| `CLIENT_URL`           | Frontend URL for CORS     | `http://localhost:5173`               |
| `MONGODB_URI`          | MongoDB connection string | `mongodb://localhost:27017/shalora`   |
| `GROQ_API_KEY`         | Groq API key              | `gsk_...`                             |
| `GROQ_MODEL`           | LLM model                 | `openai/gpt-oss-20b`                  |
| `JWT_ACCESS_SECRET`    | Access token secret       | `your-secret`                         |
| `JWT_REFRESH_SECRET`   | Refresh token secret      | `your-secret`                         |
| `N8N_WEBHOOK_URL`      | n8n webhook URL           | `https://n8n.example.com/webhook/...` |
| `N8N_WEBHOOK_SECRET`   | n8n HMAC secret           | `your-secret`                         |
| `REDIS_URL`            | Redis connection (BullMQ) | `redis://localhost:6379`              |
| `PAYMENT_OVERDUE_DAYS` | Days before overdue       | `7`                                   |

Copy `server/.env.example` to `server/.env` and fill in your values.

---

## 📡 API Overview

| Endpoint                          | Description              |
| --------------------------------- | ------------------------ |
| `GET /api/v1/health`              | Health check             |
| `POST /api/v1/auth/register`      | Register user & business |
| `POST /api/v1/auth/login`         | Login & get tokens       |
| `GET /api/v1/business/me`         | Verify business access   |
| `POST /api/v1/ai/chat`            | AI assistant chat        |
| `GET /api/v1/inventory/*`         | Inventory management     |
| `POST /api/v1/orders/*`           | Order management         |
| `GET /api/v1/customers/*`         | Customer management      |
| `GET /api/v1/employees/*`         | Employee management      |
| `POST /api/v1/approvals/*`        | Approval workflow        |
| `POST /api/v1/automation/webhook` | n8n webhook ingestion    |
| `GET /api/v1/intelligence/*`      | Analytics & forecasts    |
| `GET /api/v1/reports/*`           | Business reports         |

All business routes require authentication. Mutating actions are gated by role-based permissions.

---

## 🔐 Roles & Permissions

| Role                | Capabilities                                                                                       |
| ------------------- | -------------------------------------------------------------------------------------------------- |
| **Owner**           | Full access to all permissions                                                                     |
| **Admin**           | All permissions except employee permission management                                              |
| **Manager**         | Dashboard, inventory, customers, orders, reports, analytics, forecasts, recommendations, anomalies |
| **Inventory Staff** | Dashboard, inventory (view/create/update/adjust stock)                                             |
| **Cashier**         | Dashboard, customers, orders, payments                                                             |

---

## 🔄 Forecast Scheduling

When `REDIS_URL` is configured, BullMQ forecast queues run automatically:

- 📅 **Product-demand forecasts** — Daily at 02:00 UTC
- 📅 **Monthly revenue forecasts** — 1st of each month at 03:00 UTC
- 📅 **Forecast accuracy evaluation** — Daily at 04:00 UTC

Failed jobs retry up to 5 times with exponential backoff. Results are stored in MongoDB `ForecastJobExecution` records.

---

## 🔧 n8n Workflows

Import these files from `automation/workflows/` into your n8n instance:

1. `01-low-stock-alert.json`
2. `02-new-order-notification.json`
3. `03-payment-recorded-notification.json`
4. `04-approval-request-notification.json`
5. `05-daily-sales-summary.json`
6. `06-pending-payment-reminder.json`

Set `N8N_WEBHOOK_URL` and `N8N_WEBHOOK_SECRET` in your server `.env` to connect.

## 📄 License

ISC License

---

<p align="center">
  Built with ❤️ for smarter retail operations
</p>
