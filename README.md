# Amba Plastolite — B2B Ordering & Production Management System

**Development Partner:** NexisparkX Private Limited  
**Client:** Amba Plastolite (Indore, M.P., India)  
**Tech Stack:** React 19 + Vite + TypeScript + Tailwind CSS + TanStack Query + Zustand · Node.js + Express + TypeScript + MongoDB + Mongoose + Zod + Argon2id + Cloudinary + PDFKit + Docker

---

## Folder Structure

```
amba_bottel/
├── backend/                 # Express.js + TypeScript REST API (/api/v1)
│   ├── src/
│   │   ├── config/          # Env validation & MongoDB connection
│   │   ├── middleware/      # HTTP-only JWT cookie auth, RBAC, Zod validation, NoSQL sanitize
│   │   ├── models/          # 19 Mongoose collections & indexes
│   │   ├── routes/          # Auth, Catalogue, Draft, Orders, Templates, Admin, Production, OpenAPI
│   │   ├── services/        # Config engine, Order state machine, Cloudinary/Media, PDFKit, Audit, Notifications
│   │   └── scripts/         # Catalogue importer (43 PDF entries) & DB seeder
│   ├── tests/               # Vitest + Supertest integration suite
│   ├── Dockerfile
│   └── .env.example
├── frontend/                # React + Vite + Tailwind CSS Mobile-first PWA
│   ├── public/              # PWA manifest, Service Worker, brand icon
│   ├── src/
│   │   ├── components/      # BottlePreview, CapSwatchPhoto, StatusBadge, ErrorBoundary, AppLogo
│   │   ├── i18n/            # English & Hindi translations
│   │   ├── layouts/         # CustomerLayout, AdminLayout, ProductionLayout
│   │   ├── lib/             # API client with auto refresh-token renewal & timeouts
│   │   ├── pages/           # Customer (3-screen ordering + history), Admin (full panel), Production panel
│   │   └── store/           # Zustand app & language state
│   ├── tests/               # Playwright E2E & mobile viewport suite (320px–430px)
│   ├── Dockerfile
│   └── nginx.conf
├── docs/
│   ├── CATALOGUE_ANALYSIS_AND_UNRESOLVED_REPORT.md
│   ├── catalogue_import.json
│   ├── BUSINESS_REQUIREMENTS_AND_ARCHITECTURE.md
│   ├── DEPLOYMENT_AND_BACKUP.md
│   └── ADMIN_AND_PRODUCTION_GUIDE.md
└── docker-compose.yml
```

## Quick Start (Local)

1. Copy environment template:
   ```bash
   cp backend/.env.example backend/.env
   ```
2. Start MongoDB locally and seed the 43 catalogue entries + sample accounts:
   ```bash
   npm run seed
   ```
3. Run Backend (`:5000`) & Frontend (`:5173`):
   ```bash
   npm run dev:backend
   npm run dev:frontend
   ```
4. API OpenAPI Docs: `http://localhost:5000/api/v1/docs`

### Default Seed Credentials
- **Admin:** `admin` / `AmbaAdmin@2026`
- **Production:** `production` / `AmbaProd@2026`
- **Customer (M.P.):** `CUST-0001` (or `9826011111`) / `Customer@123`
- **Customer (Maharashtra / Out-of-MP):** `CUST-0002` (or `9826022222`) / `Customer@123`

## Automated Testing

- **Backend Integration & Unit Suite:**
  ```bash
  npm --prefix backend test
  ```
- **Frontend E2E & Mobile Responsiveness Suite (Playwright):**
  ```bash
  node frontend/tests/run-e2e.mjs
  ```
