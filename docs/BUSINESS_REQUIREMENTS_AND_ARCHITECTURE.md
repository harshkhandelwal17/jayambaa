# Amba Plastolite B2B Ordering & Production Management System — Architecture & Business Requirements

**Partner:** NexisparkX Private Limited  
**Client:** Amba Plastolite (Indore, M.P.)  
**Stack:** MongoDB + Mongoose, Express.js + Node.js + TypeScript, React + Vite + TypeScript + Tailwind CSS, TanStack Query, Zustand, Zod, Cloudinary / S3 / Local Media, PDFKit.

---

## 1. Core Domain Rules & State Machines

### 1.1 Order Lifecycle State Machine
```
RECEIVED → UNDER_REVIEW → CONFIRMED → RELEASED_TO_PRODUCTION → IN_PRODUCTION → READY → COMPLETED
    │           │             │                  │                  │
    └───────────┴─────────────┴──────────────────┴──────────────────┴──► CANCELLED
```
- **Customer submission** creates an order in `RECEIVED` (with `revisionNumber: 1` immutable snapshot).
- Only `CONFIRMED` orders can transition to `RELEASED_TO_PRODUCTION` (creates/updates `ProductionJob`).
- **Post-Release Revision Rule:** If an administrator edits an order after `RELEASED_TO_PRODUCTION` / `IN_PRODUCTION`:
  - Previous `OrderRevision` and `ProductionJob` document are marked `superseded: true`.
  - A new `revisionNumber` snapshot is created, `productionAcknowledged` resets to `false`, and production staff must acknowledge the revised instructions before continuing.
- **Optimistic Concurrency:** Orders carry a `version` integer (`__v` / explicit `version`); updates with stale version return `409 Conflict`.
- **Idempotency:** `POST /api/v1/orders` requires an `Idempotency-Key` header (stored in MongoDB with TTL/unique index per customer) to guarantee duplicate clicks/retries never create duplicate orders.

### 1.2 Dynamic Product Configuration Engine
1. **Model & Variations:** Supports capacities in `ml`, `litre`, `gm`, `kg`, plus sub-variations (e.g., `With Dom` / `Without Dom`, `With Cap` / `With Dom`).
2. **Body Colours:** Only rendered if `bodyColours.length > 1` or explicitly configured; automatically hidden on single-colour models.
3. **Cap Requirement:** `WITH_CAP` vs `WITHOUT_CAP` (only selectable when `allowWithoutCap === true`; otherwise locked to `WITH_CAP` / included). Selecting `WITHOUT_CAP` automatically clears cap colours and cap-dependent accessories.
4. **Twin Neck Dual Cap Support:** When `restrictions.dualNeck === true` (e.g., `Twin Neck`), supports selecting Primary Neck Cap Colour and Secondary/Dosing Neck Cap Colour independently.
5. **Accessories States:** `MANDATORY`, `INCLUDED_BY_DEFAULT`, `OPTIONAL`, `OPTIONAL_EXTRA`, `NOT_COMPATIBLE`, `REQUIRES_ADMIN_CONFIRMATION`. Included accessories are never double-charged.
6. **Packing & Quantity Validation:**
   - Enforces `minOrderQty`, `piecesPerPack`, `packMultiples` (or custom quantities if `allowCustomQty === true`).
   - Supports entering in `PIECES` or `PACKS` with live automatic conversion (`pieces = packs * piecesPerPack`).
   - Invalid quantities never silently mutate; backend & frontend return clear messages with nearest valid lower/upper quantities.
7. **Regional Restrictions:** Models marked `outOfMpOnly` (e.g., `Star`, `Octa`) are hidden or blocked for customers whose `state` normalizes to `Madhya Pradesh` / `MP` unless explicitly granted in `customer.allowedProducts` or overridden by admin.
8. **Pricing Visibility Modes (Global Settings & Customer Override):**
   - `HIDDEN` (default until business owner confirms)
   - `CATALOGUE`
   - `CUSTOMER_SPECIFIC`
   - `ESTIMATED`

---

## 2. MongoDB Collections & Indexes

- `users`: Staff/Admin/Production/Customer auth credentials (`email` / `mobile` / `customerCode`, `passwordHash`, `role`, `permissions[]`, `isActive`).
- `customers`: Customer master (`customerCode` unique, `contactName`, `companyName`, `mobile` unique, `billingAddress`, `deliveryAddress`, `city`, `state`, `gstNumber`, `internalNotes`, `status`, `allowedProducts[]`, `blockedProducts[]`, `pricingModeOverride`, `userId`).
- `sessions`: Refresh token hash, rotation family, userId, userAgent, expiresAt, revokedAt.
- `categories`: Dynamic categories (`name`, `nameHi`, `slug`, `sortOrder`, `isActive`).
- `captypes` & `capcolours`: Cap definitions and 10+ standard colours with real/Cloudinary image URLs.
- `accessories`: Global accessory definitions (`MEASUREMENT_CAP`, `WAD`, `FOIL`, `INDUCTION_SEAL`, `DOM`, `SPOON`, `INNER_PLUG`, etc.) with images.
- `products`: Dynamic product master (`name`, `slug`, `modelCode`, `familyGroup`, `categoryId`, `subcategory`, `images`, `bodyColours[]`, `variants[]`, `compatibleCapTypeIds[]`, `compatibleCapColourIds[]`, `includedComponents[]`, `accessoryRules[]`, `allowWithoutCap`, `restrictions`, `verificationStatus`, `reviewNotes[]`, `sortOrder`, `isActive`, `isArchived`).
- `customerpricings`: Customer-specific negotiated rates (`customerId`, `productId`, `variantKey`, `pricePaise`).
- `draftorders`: Server-backed persistent basket per customer (`items[]`, `orderNote`, `updatedAt`).
- `orders`: Active order header (`orderNumber` unique atomic via `counters`, `customerId`, `customerSnapshot`, `status`, `items[]`, `pricingVisibilitySnapshot`, `totalPaise`, `currentRevision`, `version`, `idempotencyKey`).
- `orderrevisions`: Immutable revision snapshots (`orderId`, `revisionNumber`, `superseded`, `changedBy`, `changeReason`, `diffSummary[]`, `snapshot`).
- `ordertemplates`: Saved order templates & favorite configurations per customer.
- `productionjobs`: Released manufacturing records (`orderId`, `orderNumber`, `revisionNumber`, `superseded`, `priority`, `status`, `items[]` with `completedQty`, `acknowledgedAt`, `acknowledgedBy`).
- `notifications`: In-app notifications for Admin & Production & Customer.
- `auditlogs`: Immutable audit trail (`actorId`, `actorRole`, `action`, `entityType`, `entityId`, `metadata`, `createdAt`).
- `mediaassets`: Uploaded/imported images (`url`, `publicId`, `provider`, `type`, `entityRef`).
- `settings`: Singleton platform settings (branding colours, company info, pricing visibility mode, WhatsApp config, session TTL, PDF options).
- `counters`: Atomic sequence generator (`APL-2026-0001`, `CUST-0001`).

---

## 3. REST API v1 Contracts (`/api/v1`)

- **Auth (`/auth`):** `POST /login`, `POST /refresh`, `POST /logout`, `GET /me`, `POST /change-password`
- **Catalogue (`/catalogue`):** `GET /categories`, `GET /products`, `GET /products/:slug`, `POST /validate-config`, `GET /cap-colours`, `GET /accessories`, `GET /public-config`
- **Draft Basket (`/draft`):** `GET /`, `PUT /items`, `POST /items`, `PATCH /items/:itemId`, `DELETE /items/:itemId`, `DELETE /`
- **Customer Orders (`/orders`):** `POST /` (with `Idempotency-Key`), `GET /`, `GET /frequent`, `GET /:id`, `POST /:id/repeat`, `GET /:id/pdf`
- **Templates & Favorites (`/templates`):** `GET /`, `POST /`, `DELETE /:id`
- **Admin (`/admin`):**
  - Customers CRUD + password reset + toggle active + customer pricing overrides
  - Products CRUD + duplicate + archive + reorder + CSV import/export preview/commit + unresolved review list
  - Categories / CapColours / Accessories CRUD
  - Orders queue + create on behalf of customer + edit order (creates revision) + state transitions + release to production
  - Staff accounts CRUD + permissions
  - Reports (daily/monthly, customer-wise, product-wise, capacity-wise, cap colour, accessory, pending, production) + CSV/PDF export
  - Media upload (Cloudinary / S3 / local fallback)
  - Settings & AuditLogs & Notifications
- **Production (`/production`):** `GET /jobs`, `GET /jobs/consolidated`, `GET /jobs/:id`, `POST /jobs/:id/acknowledge`, `PATCH /jobs/:id/progress`, `GET /jobs/:id/pdf`
- **Docs:** `GET /api/v1/openapi.json` & Swagger UI at `/api/v1/docs`
