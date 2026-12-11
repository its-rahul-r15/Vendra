# Multi-Vendor E-Commerce Platform — Codebase Audit & Implementation Plan

> **Target Requirements:** [`multivendor_ecommerce_feature_requirements.md`](./multivendor_ecommerce_feature_requirements.md)  
> **Repository Root:** `d:\Work\ftafat`  
> **Active Implementation Scope:** **Backend (`backend/`) + Super Admin Web Panel (`admin/`) + Customer & Seller Web App (`web/`) ONLY**  
> **Out of Current Scope (Deferred):** Mobile App (`frontend/` Expo React Native) — no changes will be made to `frontend/` in this roadmap; existing legacy backend compatibility routes (`/restaurants`, `/menu`, `/grocery`, `/orders`) will be preserved so mobile is not broken.
>
> **Interfaces Audited:**
> - **Backend API:** `backend/` (Node.js, Express `^4.22.3`, Mongoose `^9.10.2`, Socket.IO `^4.8.4`, Razorpay `^2.9.8`, PDFKit `^0.20.2`, Zod `^4.6.5`, AWS SDK S3 / Cloudflare R2, Firebase Admin)
> - **Super Admin Web Panel:** `admin/` (React `^19.2.8`, Vite `^8.3.0`, React Router `^7.18.4`, Tailwind CSS v4, Radix UI, Recharts `^3.11.3`)
> - **Customer & Seller Web App (Vendra):** `web/` (React `^19.3.1`, Vite `^8.3.6`, React Router `^7.18.5`, Zustand `^5.0.16`, Tailwind CSS v4)
> - **Mobile App (Deferred / Reference Only):** `frontend/` (Expo `^58.0.0`, React Native `0.88.1`)

---

## 1. Executive Summary: Website me Kya Hai aur Kya Nahi Hai

The codebase is currently in a **hybrid transition** between a legacy **Food & Grocery delivery app** (`Restaurant`, `MenuItem`, `GroceryProduct`, single-restaurant `Cart`) and a **V2 Multi-Vendor E-Commerce marketplace** (`Vendor`, `CatalogItem`, `VendorListing`, `CheckoutSession`, `Order`, `LedgerEntry`, `Settlement`).

### What Already Exists (Kya Hai)
- **Authentication & Core Infra:** Firebase Google Sign-In (`POST /api/v1/auth/google`), JWT access + hashed refresh token rotation, Helmet, CORS, MongoDB sanitization, XSS sanitization, in-memory rate limiting, Cloudflare R2 upload client (`r2.client.js`), and Socket.IO gateway (`socket.gateway.js`).
- **V2 Multi-Vendor Backend Foundation:**
  - `Vendor` model with store profile, `approval.status` (`pending`/`approved`/`rejected`/`suspended`), `kyc` fields, `policies`, `commission`, `staff`, and `sellerApplication`.
  - Seller onboarding (`/vendors/apply`, `/admin/seller-applications`, approve/reject flow).
  - Seller-isolated `/api/v1/vendors/my/*` routes (`requireApprovedSeller` middleware) for analytics, products, orders, returns, earnings, payouts history, settings, reviews + replies, and R2 media upload.
  - Multi-seller checkout splitting (`POST /api/v1/checkout/sessions` creates 1 `CheckoutSession` + N vendor `Order` sub-orders) and atomic listing-level stock reservation (`inventoryService.reserveStock`).
  - Double-entry style `LedgerEntry` recording on order delivery (`ledgerService.recordOrderDelivered`) and `Settlement` schema.
  - Invoice PDF generation (`pdfkit` in `invoicePdf.service.js`).
- **Web Seller Panel (`web/src/pages/VendorDashboardPage.jsx`):** Functional V2 seller dashboard with Overview, Products (with variants & R2 upload), Orders (confirm/pack/ship/deliver + manual tracking + notes), Returns (approve/reject), Earnings & Payout History view, Reviews + Reply, Notifications, and Store Settings.
- **Web Customer Storefront (`web/src/pages/*`):** Home feed, categories tree with client-side filters, shops directory & shop detail, product detail page, checkout page (Razorpay + COD), order list & detail, and account/address management.
- **Admin Web Panel (`admin/src/pages/*`):** Dashboard, Live Orders (list, detail sheet, status updates, invoice generate/send/download, refund modal), Sellers (approved list + pending applications + seller products), Catalog (commerce products + categories), Coupons, Banners, Hero Config, Remote Config (Home Config & Vertical kill switches), Users, Notifications broadcast, Master Data, and Audit Logs.

### What Is Missing or Broken (Kya Nahi Hai / Kya Toota Hai)
1. **Critical Broken Wiring & Financial/Security Bugs:**
   - **Webhook routing & middleware bug:** `POST /api/v1/payments/webhook` hits legacy `webhook.controller.js` instead of `payment.service.js:processWebhookEvent` (so `WebhookEvent` idempotency, `CheckoutSession` payment completion, and `commitReservation` never run via webhook). Also `app.js` mounts global `express.json()` before `express.raw()`, breaking raw webhook parsing.
   - **Checkout pricing & Razorpay bugs (`checkout.service.js`):** Hardcoded `couponCode ? 5000 : 0` discount; full delivery/packaging fee copied onto *every* vendor sub-order; hardcoded `5%` tax on sub-orders; `razorpayClient.createOrder({ amountPaise })` passes wrong key (`amountPaise` instead of `amount`), causing Razorpay order creation to fail silently; no MongoDB transaction around stock reserve + order save; no expired session cleanup job.
   - **Payment confirmation gap (`payment.service.js:confirmPayment`):** Skips signature verification if `razorpay_signature` is omitted, does not check `CheckoutSession`/`Order` user ownership, and does not guard against double-committing stock on repeat calls.
   - **Refunds & Returns disconnect:** Seller return approval (`handleSellerReturnDecision`) and Admin refund (`processRefundAdmin`) never invoke `razorpayClient.createRefund`, never trigger `ledgerService.recordOrderRefund`, and never restock returned items.
   - **Admin UI/API mismatches:** `Coupons.jsx` sends `discountPercentage`/`discountAmount` while backend requires `value`; `RemoteConfig.jsx` `Publish Remote Config` only updates local React state; `Dashboard.jsx` calls undefined `toggleRainSurge`; `LiveOrders.jsx` drops cancel reason in `AppContext.jsx`; `MasterData.jsx` dietary/reason add & delete are local-state only; `Catalog.jsx` drops `gstPercent` on save; `Restaurants.jsx` `Add Seller` writes to legacy `Restaurant` instead of `Vendor`; `admin.routes.js` `/hero-configs/reorder` is shadowed by `/hero-configs/:id`; `AuditLogs.jsx` reads `log.createdAt` while model uses `at`; `admin.routes.js` blocks `catalog_admin`, `finance_admin`, and `support_admin` roles.
2. **Missing P0 Marketplace Workflows:**
   - **Admin Commission & Payout Workflow:** No UI or admin routes to configure global/seller commission, manage `Settlement` payouts (create/approve/reject/mark paid), or view payment transaction history; no seller `Request Payout` endpoint/UI.
   - **Multi-Seller Cart:** Web `CartPage` uses `localStorage` only (`cartApi` unused), drops selected variant/color options, does not group cart by seller, and `CheckoutPage` only redirects to `orders[0]` on multi-seller checkout. Mobile (`frontend/`) has no V2 commerce cart/checkout or V2 seller dashboard at all (food-only).
   - **Product & Seller Governance:** No seller product approval queue, no `Brand` management, no proper variant SKU/size/color/weight/dimensions/specs UI, no seller KYB document review UI, no seller suspension/block UI, no admin view of seller orders/earnings.
   - **Customer & Order Ops:** No return management UI in Admin, no shipping tracking display on customer `OrderDetailPage`, no customer invoice download, no customer reviews/wishlist on Web, no Admin UI for `SupportTicket` complaints or review moderation, no subcategories UI in `Catalog.jsx`.
3. **Missing P1 & P2 Features:**
   - Background workers (`bullmq`/`ioredis`) are mocked/disabled (`server.js:67`); Email and SMS workers are logger stubs; WhatsApp notifications do not exist.
   - Bulk CSV/Excel product upload, bulk price/stock/order/invoice actions, AI Product Assistant, automated Shipping/AWB/courier partner integration, Seller-Customer chat, advanced analytics/P&L/exports, fraud monitoring, and all P2 features (multi-warehouse, subscriptions, loyalty, real wallet, affiliate, flash-sale scheduler, i18n, multi-currency, PWA).

---

## 2. Critical Existing Bugs to Fix First (Audit Findings)

Before adding new features, these verified defects in existing code must be resolved:

| # | Area | Exact Location | Observed Defect |
|---|---|---|---|
| B1 | Payment Webhook | `backend/src/modules/payments/payment.routes.js`, `backend/src/app.js` | `express.json()` runs globally in `app.js:76` before `/api/v1`; `/payments/webhook` points to legacy `webhook.controller.js` instead of `paymentService.processWebhookEvent` (`WebhookEvent` idempotency unused). |
| B2 | Payment Confirm | `backend/src/modules/payments/payment.service.js:confirmPayment` | `if (razorpay_signature && ...)` allows bypassing verification if signature omitted; missing user ownership check & duplicate-confirm stock commit guard. |
| B3 | Checkout Razorpay | `backend/src/modules/checkout/checkout.service.js:210` | Calls `razorpayClient.createOrder({ amountPaise: totalPaise })`, but `razorpay.client.js` expects `{ amount }` -> `amount` is `undefined`, caught & swallowed. |
| B4 | Checkout Math & Coupons | `backend/src/modules/checkout/checkout.service.js:139,180-186` | Hardcodes `discountPaise = couponCode ? 5000 : 0`; copies full delivery & packaging fee onto every sub-order; hardcodes 5% sub-order tax; omits `commissionPaise`/`vendorPayablePaise`; lacks DB transaction on `reserveStock` + `Order.save()`. |
| B5 | Broken Catalog Routes | `backend/src/modules/catalog/catalog.routes.js:68-94`, `catalog.controller.js` | Routes call `createMasterItem`, `createVendorItem`, `createListing`, `updateListing` which do not exist on `CatalogController` (`TypeError`); `createCategory` is defined twice. |
| B6 | Admin RBAC & Support | `backend/src/modules/admin/admin.routes.js:11`, `support.service.js` | `requireRole([ROLES.ADMIN])` blocks `catalog_admin`, `finance_admin`, `support_admin`; `support.service.js` checks `role === 'admin'` literally, blocking `super_admin` & `support_admin`. |
| B7 | Admin Route Shadowing | `backend/src/modules/admin/admin.routes.js:56-58` | `PUT /hero-configs/:id` is mounted before `PUT /hero-configs/reorder`, intercepting `reorder` as `:id`. |
| B8 | Dashboard & Platform Analytics | `backend/src/modules/admin/admin.service.js:getDashboardOverview`, `analytics.service.js` | `activeOrders` check misses V2 statuses (`PLACED`, `ACCEPTED`, `PACKED`, `SHIPPED`); `getPlatformAnalytics` sums `$totalAmount` which is unset on V2 `CheckoutSession` orders (`pricing.totalPaise` is set). |
| B9 | Admin Coupons Bug | `admin/src/pages/Coupons.jsx`, `backend/src/modules/coupons/coupon.service.js` | `Coupons.jsx` sends `discountPercentage` / `discountAmount`, while `coupon.service.js` reads `data.value ?? data.discountValue` and `Coupon` schema requires `value`. |
| B10 | Admin Remote Config & Dashboard | `admin/src/pages/RemoteConfig.jsx`, `Dashboard.jsx`, `admin/src/context/AppContext.jsx` | `updateConfig` only sets React state (never calls backend); `getBootstrapConfig` response shape mismatches `AppContext`; `Dashboard.jsx` invokes undefined `toggleRainSurge`. |
| B11 | Admin Cancel / MasterData / Catalog / Audit | `admin/src/context/AppContext.jsx`, `MasterData.jsx`, `Catalog.jsx`, `AuditLogs.jsx` | `updateOrderStatus` drops 3rd `reason` param; `MasterData` dietary/reason add & delete are local-only; `Catalog` drops `gstPercent`; `AuditLogs` reads `log.createdAt` instead of `audit.model.js` `at`. |
| B12 | Seller Add/Menu Legacy Split | `admin/src/pages/Restaurants.jsx`, `backend/src/modules/admin/admin.service.js` | `Add Seller` calls `POST /restaurants` (`Restaurant` model), while `listSellersAdmin` queries `Vendor` (so created sellers don't appear); `handleAddDish` writes to `MenuItem` while `getRestaurantMenu` reads `VendorListing`. |
| B13 | Web Cart Variants & Multi-Order Redirect | `web/src/stores/cart.store.js`, `ProductPage.jsx`, `CheckoutPage.jsx` | `cart.store.js` drops `options.color`/`options.variant` passed from `ProductPage`; `CheckoutPage` only navigates to `orders[0]._id` on multi-seller checkout. |
| B14 | Broadcast Audience & Delivery Ledger | `backend/src/modules/admin/admin.service.js`, `delivery.service.js` | Broadcast `owners` queries `restaurant_owner` only (misses `merchant_owner`); `delivery.service.js` marks orders `DELIVERED` without calling `ledgerService.recordOrderDelivered`. |

---

## 3. Complete Feature Gap Analysis (Requirements vs Current Codebase)

**Legend:** `✅ Implemented` | `🟡 Partial / Legacy / Buggy` | `❌ Missing`

---

### §1. Super Admin Panel (P0)

#### 1.1 Dashboard & Analytics — P0
| Requirement | Status | Current State in Codebase | Gap / What Is Needed |
|---|---|---|---|
| Total revenue overview | 🟡 Partial | `Dashboard.jsx` shows `stats.todayGmv` from `GET /admin/dashboard` (`financials.grossMerchandiseValue`), but it's all-time GMV mislabeled as Today's GMV and `gmvGrowth` is hardcoded `'+0%'`. | Return accurate today vs all-time GMV + period growth % from `GET /admin/dashboard`. |
| Total orders | ✅ Implemented | `Dashboard.jsx` KPI card + `GET /admin/dashboard` (`orders.total`). | Keep synced with server pagination count. |
| Total sellers | 🟡 Partial | `GET /admin/dashboard` & `Restaurants.jsx` count only approved non-food/grocery `Vendor` docs (`listSellersAdmin`). | Return total/active/pending/suspended seller counts across verticals. |
| Total customers | 🟡 Partial | `Dashboard.jsx` counts client-side over `users` fetched with `limit: 100`. | Return exact customer count from `GET /admin/dashboard` (`User.countDocuments({ role: 'customer' })`). |
| Total products | ❌ Missing | Only `categories.length` shown on `Dashboard.jsx`. | Count `VendorListing` / `CatalogItem` in `GET /admin/dashboard` and display KPI card. |
| Pending orders | 🟡 Partial | `Dashboard.jsx` filters `o.status === 'PENDING'`; backend misses `PLACED`, `PACKED`, `SHIPPED`. | Unify V2 uppercase statuses (`PLACED`, `PAYMENT_PENDING`, `ACCEPTED`, `PACKED`) in backend & Admin UI. |
| Pending seller approvals | ❌ Missing | Only fetched inside `Restaurants.jsx` (`GET /admin/seller-applications`), not on Dashboard. | Add `pendingSellerApprovals` to `GET /admin/dashboard` and clickable KPI badge on `Dashboard.jsx`. |
| Total platform commission earned | ❌ Missing | Not computed in `getDashboardOverview` or shown in `Dashboard.jsx`. | Aggregate `LedgerEntry` (`accountType: 'PLATFORM_COMMISSION'`) in backend and show KPI card. |
| Today's, weekly and monthly sales | ❌ Missing | Only cumulative GMV exists on `Dashboard.jsx`. | Add `today`, `week`, `month` GMV aggregations in `GET /admin/dashboard` and UI switcher. |
| Revenue analytics graph | ❌ Missing | `Dashboard.jsx` has Order Status PieChart + static SVG sparkline; `GET /analytics/platform` exists (with `totalAmount` bug) but is unused. | Fix `analytics.service.js` to use `pricing.totalPaise ?? totalAmount`, wire Recharts Area/Line chart in `Dashboard.jsx`. |
| Top-selling products | ❌ Missing | Not in backend dashboard or `Dashboard.jsx`. | Aggregate top products from `Order.items` and render card on `Dashboard.jsx`. |
| Top-performing sellers | 🟡 Partial | Computed client-side over first 100 orders in `Dashboard.jsx` with static sparkline. | Compute server-side in analytics/dashboard API with real revenue & order count. |
| Recent order activity | ✅ Implemented | `Dashboard.jsx` `Recent Orders Stream` renders `orders.slice(0, 6)`. | Ensure V2 statuses & seller names render accurately. |

#### 1.2 Seller Management — P0
| Requirement | Status | Current State in Codebase | Gap / What Is Needed |
|---|---|---|---|
| View all sellers | ✅ Implemented | `Restaurants.jsx` + `GET /admin/restaurants` (approved non-food/grocery `Vendor`s). | Add status tabs (`All`, `Approved`, `Pending`, `Suspended`, `Rejected`) and remove vertical hard-exclusion or make filterable. |
| Approve or reject seller registrations | ✅ Implemented | `Restaurants.jsx` (`Pending Sellers`) + `POST /admin/seller-applications/:id/approve` & `/reject`. | Works; add rejection reason validation & KYC preview inside modal. |
| View and manage seller profiles | 🟡 Partial | `Restaurants.jsx` shows detail summary & `Edit Seller` dialog (only updates `isOpen`/`isVerified`); `Add Seller` writes to legacy `Restaurant` instead of `Vendor`. | Refactor `Add Seller` & `Edit Seller` to use `Vendor` APIs (`POST/PATCH /admin/sellers/:id`) for full profile/address/contact/policies. |
| Seller KYC verification | 🟡 Partial | Shows `gstNumber` in Pending view; Edit toggles `isVerified` (`kycStatus`); backend stores `panNumber`, `fssaiNumber`, bank details, `kybDocs`. | Expose PAN, FSSAI, bank/UPI details & explicit `Verify / Reject KYC` controls in Admin Seller Detail modal. |
| Activate or deactivate sellers | ✅ Implemented | `PATCH /admin/restaurants/:id/status` toggles `Vendor.isOpen`. | Also support `Vendor.isActive` (store deactivation) cleanly. |
| Suspend or block sellers | ❌ Missing | `Vendor.approval.status` supports `'suspended'`, and `/vendors/:id/pause|resume` exist, but Admin UI has none. | Add `POST /admin/sellers/:id/suspend` & `/reactivate` with reason + UI controls & Suspended tab. |
| View seller products | ✅ Implemented | `Restaurants.jsx` (`GET /admin/sellers/:vendorId/products`, toggle, delete). | Fix `handleAddDish` legacy call so admin adds `CatalogItem` + `VendorListing` for that `Vendor`. |
| View seller orders | ❌ Missing | Not in Seller Details view; `LiveOrders.jsx` has no seller filter dropdown. | Add `Orders` tab inside Seller Detail drawer + `vendorId` query filter in `GET /admin/orders` and `LiveOrders.jsx`. |
| View seller earnings | 🟡 Partial | Client-side gross sum from recent 100 orders in `Restaurants.jsx`. | Wire `GET /admin/sellers/:vendorId/earnings` using `ledgerService` (gross, commission, refunds, net payable, settled). |
| Configure seller-wise commission | 🟡 Partial | `Vendor.commission` (`percent`, `flatPaise`) exists in schema & `ledger.service.js`; `Restaurants.jsx` shows `commissionRate` & collects it on legacy Add Seller only. | Add `commission.percent` & `commission.flatPaise` to Admin Seller Edit & `PATCH /admin/sellers/:vendorId/commission`. |
| Track seller performance | 🟡 Partial | Client-side item sales & rating only; `GET /analytics/restaurants/:id` unused. | Add seller performance endpoint (fulfillment SLA, cancellation rate, return rate, rating, revenue trend). |
| Manage seller documents | ❌ Missing | `Vendor.approval.kybDocs` exists in schema only. | Add R2 document upload on seller onboarding/settings + Admin KYB document viewer & verification status per doc. |

#### 1.3 Product Management — P0
| Requirement | Status | Current State in Codebase | Gap / What Is Needed |
|---|---|---|---|
| View all products | 🟡 Partial | `Catalog.jsx` (`GET /catalog/admin/products` -> commerce only, mostly `'Marketplace Store'`); `Restaurants.jsx` views per-seller products; `GroceryProducts.jsx` is unrouted. | Build unified Admin Products list across all sellers (`GET /admin/products`) with seller, category, vertical, status, and stock filters. |
| Approve or reject submitted products | ❌ Missing | Seller products publish immediately as `active`. | Add `approvalStatus` (`pending`/`approved`/`rejected`) + `rejectionReason` on `VendorListing`, seller submission queue, and Admin Approve/Reject UI. |
| Edit or remove products | ✅ Implemented | `Catalog.jsx` (`PATCH/DELETE /catalog/admin/products/:listingId`) & `Restaurants.jsx`. | Extend to edit any seller's listing cleanly and enforce order-history safe archival. |
| Enable or disable products | ✅ Implemented | `Catalog.jsx` (`isActive`) & `Restaurants.jsx` (`isAvailable` toggle). | Works across commerce listings. |
| Manage categories and subcategories | 🟡 Partial | `Catalog.jsx` has category CRUD (`/catalog/categories`); `Category.parentId` & `/categories/tree` exist in backend, **missing subcategory UI**. | Add parent category selector (`parentId`) & expandable tree view in `Catalog.jsx` Categories tab. |
| Manage brands | ❌ Missing | `CatalogItem.brandId` exists in schema only. | Create `Brand` model, `/api/v1/brands` + `/admin/brands` CRUD, and Brand tab/selector in `Catalog.jsx`. |
| Manage product attributes | 🟡 Partial | `Catalog.jsx` has `sku`, `unit`, `colors`, `tags`, `gstPercent` (`gstPercent` dropped on save); `MasterData.jsx` has broken dietary/reason persistence. | Fix `gstPercent` save, fix `MasterData.jsx`, add Category Attribute Templates (key/type/options). |
| Manage product variants (size, colour, etc.) | 🟡 Partial | `VendorListing.variants` exists in backend, but `Catalog.jsx` only has a comma-separated `Colors` text input. | Build structured Variant Matrix editor (size, color, SKU, price, MRP, stock) in Admin `Catalog.jsx`. |
| Manage featured products | ❌ Missing | `GroceryProducts.jsx` has `isSpecialDeal`/`isTrending` (unrouted); commerce listings lack `isFeatured`. | Add `isFeatured` / `featuredOrder` on `VendorListing` + Featured toggle & filter in `Catalog.jsx`. |
| Monitor out-of-stock products | 🟡 Partial | `Catalog.jsx` lacks stock filters (`ALL/LIVE/HIDDEN` only); `GroceryProducts.jsx` is unrouted. | Add `Out of Stock` & `Low Stock` filter tabs + alert banner in `Catalog.jsx`. |

#### 1.4 Order Management — P0
| Requirement | Status | Current State in Codebase | Gap / What Is Needed |
|---|---|---|---|
| View all marketplace orders | ✅ Implemented | `LiveOrders.jsx` + `GET /admin/orders` (currently fetched with `limit: 100`). | Add server-side pagination UI (`Pagination.jsx` already exists) & parent `CheckoutSession` grouping toggle. |
| View complete order details | ✅ Implemented | `LiveOrders.jsx` detail `<Sheet>` via `GET /admin/orders/:id/detail`. | Add shipping/tracking info, pricing breakdown (commission, tax, discount, seller payable), return/refund details, and payment tx ID. |
| Filter orders by status | 🟡 Partial | `LiveOrders.jsx` only filters `PENDING`, `PREPARING`, `OUT_FOR_DELIVERY`, `DELIVERED`, `CANCELLED`. | Add all V2 statuses (`PAYMENT_PENDING`, `PLACED`, `CONFIRMED`, `PACKED`, `SHIPPED`, `RETURN_REQUESTED`, `REFUNDED`, `REJECTED`). |
| Search orders | ✅ Implemented | Search by order #, customer, phone, seller in `LiveOrders.jsx`. | Wire search query directly to `GET /admin/orders?search=` for >100 orders. |
| Cancel orders according to platform policy | 🟡 Partial | `AppContext.jsx:updateOrderStatus` drops cancel reason; `admin.service.js:updateOrderStatusAdmin` skips inventory release & policy checks. | Pass `reason`, release reserved/committed inventory, enforce policy rules, and trigger auto-refund if prepaid. |
| Manage return and refund requests | 🟡 Partial | Admin has `Process Refund` modal (`POST /admin/orders/:id/refund` stub, no Razorpay/ledger); **Admin Return Management is MISSING** (`returnRequest` stripped in `AppContext`). | Add `GET /admin/returns`, `PATCH /admin/returns/:orderId` (override/resolve), real Razorpay refund execution, ledger debit, and Returns tab/filter in `LiveOrders.jsx`. |
| Track order status | ✅ Implemented | Timeline & single/bulk status update in `LiveOrders.jsx`. | Display `order.shipping` (`carrier`, `trackingNumber`, `trackingUrl`). |
| View order history | ✅ Implemented | Order list + `timeline` array in detail sheet. | Complete once paginated server-side. |
| Download invoices | ✅ Implemented | Generate, Send (status flip only), and Download PDF (`invoicePdf.service.js`). | Fix state-based CGST/SGST vs IGST calculation & actually email PDF on `sendInvoice`. |
| Track payment status | 🟡 Partial | Table only shows `paymentMethod` (`ONLINE`/`COD`), not `payment.status`. | Display `payment.status` badge (`pending`, `paid`, `failed`, `refunded`, `COD_COLLECTED`) & filter in `LiveOrders.jsx`. |

#### 1.5 Commission, Payments & Payouts — P0
| Requirement | Status | Current State in Codebase | Gap / What Is Needed |
|---|---|---|---|
| Configure global commission settings | ❌ Missing | `FeeConfig` has no global commission fields; `RemoteConfig.jsx` has none. | Add `defaultCommissionPercent` & `defaultCommissionFlatPaise` to `FeeConfig` + `RemoteConfig.jsx`. |
| Configure seller-specific commission | 🟡 Partial | `Vendor.commission` in schema; Admin UI only has read-only badge & legacy Add Seller input. | Add Commission edit fields to Admin Seller Edit modal + `PATCH /admin/sellers/:id/commission`. |
| Support percentage-based and fixed commissions | 🟡 Partial | Supported in `Vendor.commission` & `ledger.service.js`, missing in Admin UI/API. | Expose both `percent` and `flatPaise` (and combination/mode) in Admin UI & `FeeConfig`. |
| Calculate platform commission | 🟡 Partial | Calculated in `ledger.service.js:recordOrderDelivered` on `DELIVERED` only. | Also calculate provisional `commissionPaise` & `vendorPayablePaise` at checkout time on `Order.pricing`, and settle/adjust in `LedgerEntry` on delivery/refund. |
| Track seller earnings | 🟡 Partial | Only seller endpoint `/vendors/my/earnings` exists; Admin sees gross sales only. | Add `GET /admin/finance/sellers` showing per-seller gross, commission, refunds, available balance, and settled amount. |
| Manage seller payouts | ❌ Missing | `Settlement` model exists with no admin routes or UI. | Create `GET /admin/payouts`, `POST /admin/payouts/generate` (from `VENDOR_PAYABLE` ledger), and new `Payouts` Admin page. |
| Approve or reject payout requests | ❌ Missing | No payout request workflow exists. | Add `REQUESTED`/`REJECTED` statuses to `Settlement`, `POST /admin/payouts/:id/approve|reject|mark-paid` + Admin UI. |
| View payout history | ❌ Missing | Seller-only `/vendors/my/payouts` exists. | Add Admin Payout History table with transaction ID, bank snapshot, method, and status filter. |
| View payment transaction history | ❌ Missing | `Payment` model exists, no admin API or UI; `checkout.service` doesn't even create `Payment` docs. | Persist `Payment` doc on every checkout/webhook/confirm and add `GET /admin/payments` + Admin Payments view. |
| Manage refunds | 🟡 Partial | `LiveOrders.jsx` has per-order refund button (`processRefundAdmin` stub). | Create `GET /admin/refunds`, real Razorpay `createRefund`, `Refund` model sync, `LedgerEntry` refund debit, and Refunds queue UI. |
| Configure tax and GST settings | 🟡 Partial | `RemoteConfig.jsx` saves global `taxPercent` & `taxEnabled`; `Catalog.jsx` drops `gstPercent`; `invoicePdf.service.js` hardcodes 9%/9%/18%. | Fix `Catalog.jsx` `gstPercent` save, support GST slabs (`0/5/12/18/28%`), and compute dynamic CGST/SGST vs IGST from seller vs customer state. |

#### 1.6 Customer Management — P0
| Requirement | Status | Current State in Codebase | Gap / What Is Needed |
|---|---|---|---|
| View all customers | ✅ Implemented | `Users.jsx` (`GET /admin/users`) with `CUSTOMER` filter. | Add server-side pagination & customer-specific metrics. |
| View customer profiles | 🟡 Partial | Table row + Edit role/active modal only. | Add Customer Detail Drawer (`Users.jsx`) showing full profile, wallet/stats, addresses, and orders. |
| View customer order history | ❌ Missing | Only `ordersCount` badge shown. | Add `GET /admin/users/:id/orders` and render inside Customer Detail Drawer. |
| Block or unblock customers | ✅ Implemented | `Users.jsx` (`PATCH /admin/users/:userId` `isActive`). | Works; add block reason & prevent blocked user login/refresh. |
| View customer addresses | ❌ Missing | `User.addresses` stripped in `AppContext.jsx` and omitted in `Users.jsx`. | Pass `addresses` in `AppContext` & show in Customer Detail Drawer. |
| Manage customer complaints | ❌ Missing | Backend `/api/v1/support` exists (with role bug), zero UI in `admin/src`. | Fix `support.service.js` RBAC and build Admin Support/Complaints page (`Support.jsx`). |
| Moderate customer reviews | ❌ Missing | `Review.isVisible` exists in model, no admin routes or UI. | Add `GET /admin/reviews`, `PATCH /admin/reviews/:id/visibility`, `DELETE /admin/reviews/:id` + Reviews Moderation tab/page. |

#### 1.7 Marketing & Promotions — P0
| Requirement | Status | Current State in Codebase | Gap / What Is Needed |
|---|---|---|---|
| Create and manage coupons | 🟡 Partial | `Coupons.jsx` create payload bug (`discountPercentage`/`discountAmount` vs `value`); no edit modal, usage limits, or V2 vendor scope; not wired in `checkout.service.js`. | Fix payload & `coupon.service.js` (support `Vendor`), wire into `checkout.service.js`, add edit modal + `usageLimit`/`perUserLimit`/`vendorId` UI. |
| Configure discounts | 🟡 Partial | Product `mrpPaise` vs `pricePaise` + coupons (buggy). | Add seller/admin discount rules (category/storewide/cart-level automatic discounts). |
| Schedule flash sales | ❌ Missing | `frontend/store/flashDeal.store.ts` is client stub; no backend model or Admin UI. | Create `FlashSale` model (`startAt`, `endAt`, `items`, `discount`), backend scheduler/query, and Admin Flash Sales page. |
| Manage homepage banners | ✅ Implemented | `Banners.jsx` (`/banners*`) + `HeroConfig.jsx` (`/admin/hero-configs*`, reorder bug) + `RemoteConfig.jsx` Home sections. | Fix `PUT /admin/hero-configs/reorder` route order and expose banner `startDate`/`endDate` in `Banners.jsx`. |
| Manage featured categories | 🟡 Partial | `Catalog.jsx` toggles `isActive` & `sortOrder`; `RemoteConfig.jsx` sets section visibility/limit. | Add `isFeatured` flag on `Category` + toggle in `Catalog.jsx`. |
| Create promotional campaigns | 🟡 Partial | `Notifications.jsx` broadcasts push/in-app + `Banners.jsx`. | Add scheduled campaign entity combining banner + coupon + multi-channel notification. |
| Manage newsletter subscriptions | ❌ Missing | No model, endpoint, or UI. | Create `NewsletterSubscriber` model, public subscribe/unsubscribe API, and Admin list/export UI. |

#### 1.8 Platform Settings — P0
| Requirement | Status | Current State in Codebase | Gap / What Is Needed |
|---|---|---|---|
| Website settings | 🟡 Partial | `RemoteConfig.jsx` saves Home sections & Vertical switches, **but `Publish Remote Config` only sets local React state**; `HomeConfig.companyInfo` has no UI. | Create `PlatformSettings` model (or expand `HomeConfig`/`FeatureFlag`), add `PUT /admin/settings` API, and wire `RemoteConfig.jsx`. |
| Logo and favicon management | ❌ Missing | No upload/settings UI or backend fields. | Add `logoUrl` & `faviconUrl` to `PlatformSettings` + R2 upload in Admin Settings page. |
| Payment gateway configuration | ❌ Missing | `enableCOD`/`enableWallet` are local-state switches only in `RemoteConfig.jsx`. | Persist enabled payment methods (Razorpay, COD, Wallet), COD max order limit, and gateway status (never expose secret keys in client GET). |
| Shipping configuration | 🟡 Partial | Global `baseDeliveryFee` & `deliveryFeeEnabled` in `FeeConfig`. | Add free-shipping threshold, shipping zones/pincodes, flat/weight slabs, and courier partner config. |
| Tax configuration | 🟡 Partial | Global `taxPercent`/`taxEnabled` in `FeeConfig`; product `gstPercent` dropped in `Catalog.jsx`. | Fix `gstPercent` save, add tax-inclusive/exclusive mode & state GST rules. |
| Commission configuration | ❌ Missing | No global commission UI/config. | Add global commission % and flat fee settings to `FeeConfig` + Admin Settings UI. |
| Email and SMS configuration | ❌ Missing | `email.worker.js` and `sms.worker.js` are console-log stubs. | Add `NotificationProviderConfig` (SMTP/Resend/SES, MSG91/Twilio, WhatsApp provider) settings & template editor. |
| Manage privacy policy and terms | ❌ Missing | Hardcoded `/terms` & `/privacy` links in `HomeConfig.companyInfo.legal`. | Add `LegalDocument` model/CMS fields (Privacy Policy, Terms, Refund Policy, Seller Agreement) + Admin editor + Web/Mobile public pages. |
| Admin profile and password management | ❌ Missing | Google OAuth only (`POST /auth/google`); no admin profile editor. | Add Admin Profile page (name, avatar, phone, session info; optional password management if email/password auth is enabled). |
| Role-based admin access and permissions | 🟡 Partial | `roles.js` defines 9 roles & 13 permissions; `AuthContext` allows 6 admin roles, **but `admin.routes.js` blocks `catalog_admin`, `finance_admin`, `support_admin`** and UI has no permission gating or role editor. | Replace single `requireRole([ROLES.ADMIN])` with `requirePermission(...)` per route group, gate Admin sidebar/actions in `admin/src`, and add Admin Staff & Role Management UI in `Users.jsx`. |

---

### §2. Seller Panel (P0)

> **Note:** On **Web (`web/src`)**, the V2 Seller Panel (`VendorDashboardPage.jsx`) is partially/largely built. On **Mobile (`frontend/`)**, `app/(owner)/*` is **100% legacy food-only** (`Restaurant` + `MenuItem`) and lacks V2 multi-vendor e-commerce support.

#### 2.1 Seller Dashboard — P0
| Requirement | Status (Web) | Status (Mobile) | Current State & Gap |
|---|---|---|---|
| Total sales | ✅ Implemented | 🟡 Legacy | Web `SellerOverviewTab.jsx` shows `grossRevenuePaise` (`GET /vendors/my/analytics`). Mobile shows food today revenue. |
| Total orders | ✅ Implemented | 🟡 Legacy | Web `SellerOverviewTab.jsx` KPI `Total Orders`. |
| Pending orders | ✅ Implemented | 🟡 Legacy | Web `SellerOverviewTab.jsx` KPI `Pending Actions`. |
| Completed orders | ✅ Implemented | 🟡 Legacy | Web `SellerOverviewTab.jsx` KPI `Delivered Orders`. |
| Cancelled orders | ✅ Implemented | ❌ Missing | Web `SellerOverviewTab.jsx` KPI `Cancelled Orders`. |
| Total products | 🟡 Partial | ❌ Missing | Web shows `Active Products` only (excludes `draft` products). Add total + draft count. |
| Low-stock products | ✅ Implemented | ❌ Missing | Web shows `Low Stock Alerts` KPI + `Low Stock Attention Required` strip. |
| Total earnings | 🟡 Partial | ❌ Missing | Gross sales on Overview; net earnings only in `SellerEarningsTab.jsx`. Show Net Earnings on Overview too. |
| Pending payouts | ❌ Missing | ❌ Missing | Neither Overview nor Earnings shows Pending Payouts amount KPI. |
| Available balance | 🟡 Partial | ❌ Missing | Shown in `SellerEarningsTab.jsx`, missing on `SellerOverviewTab.jsx`. |
| Sales analytics graph | 🟡 Partial | ❌ Missing | Web has CSS bar `Daily Sales Trend` + SVG PieChart, but `MiniSparkline` is hardcoded static SVG. |
| Recent orders | ❌ Missing | ❌ Missing | No recent orders widget on `SellerOverviewTab.jsx` (must switch to Orders tab). |
| Top-selling products | ✅ Implemented | ❌ Missing | Web `SellerOverviewTab.jsx` renders `data.topProducts`. |

#### 2.2 Product Management — P0
| Requirement | Status (Web) | Status (Mobile) | Current State & Gap |
|---|---|---|---|
| Add a new product | ✅ Implemented | 🟡 Legacy | Web `SellerProductsTab.jsx` (`POST /vendors/my/products`). Mobile is food dish only. |
| Edit product details | ✅ Implemented | 🟡 Legacy | Web `SellerProductsTab.jsx` (`PATCH /vendors/my/products/:listingId`). |
| Delete products (order/history safe) | ✅ Implemented | 🟡 Legacy | Web archives listing (`DELETE /vendors/my/products/:listingId`), preserving historical order snapshots. |
| Upload product images | ✅ Implemented | 🟡 Legacy | Web uses R2 (`POST /vendors/my/upload`) + URLs. Mobile has URL text box only. |
| Add product name and description | ✅ Implemented | 🟡 Legacy | Web `SellerProductsTab.jsx`. |
| Select category and subcategory | 🟡 Partial | 🟡 Legacy | Web loads flat `GET /catalog/categories` into one dropdown. Needs hierarchical Category -> Subcategory selector. |
| Manage product SKU | ❌ Missing | ❌ Missing | `vendor.validation.js` / `vendor.service.js` / `SellerProductsTab.jsx` lack SKU input (even though `ProductPage.jsx` displays `attributes.barcode` as SKU). |
| Set product price | ✅ Implemented | 🟡 Legacy | Web `Selling Price (₹)` -> `pricePaise`. |
| Set discounted price | 🟡 Partial | ❌ Missing | Derived from `mrpPaise` vs `pricePaise`; no explicit discount price/date window. |
| Manage stock quantity | 🟡 Partial | 🟡 Legacy | Web edits `stock.available`, **but `reorderLevel` has no JSX input** and direct edits skip `InventoryMovement`. |
| Add product variants (size, colour, etc.) | 🟡 Partial | ❌ Missing | Web supports `{ name, priceRupees, stock }`; lacks separate Size/Color attributes, variant SKU, variant MRP, and `attributes.colors` editor. |
| Add product specifications | ❌ Missing | ❌ Missing | No specs key-value editor; `unit` & `gstPercent` exist in `EMPTY_FORM` but have **no inputs in JSX**. |
| Set product weight and dimensions | ❌ Missing | ❌ Missing | Not in `CatalogItem`/`VendorListing` schema, validation, or UI (needed for shipping rate calc). |
| Manage product status (active/draft) | ✅ Implemented | ❌ Missing | Web `active`/`draft` selector & filter. |
| View product approval status | ❌ Missing | ❌ Missing | No admin product approval workflow exists yet. |
| Bulk product upload using CSV/Excel | ❌ Missing | ❌ Missing | No CSV/Excel template, parser, or bulk import API/UI. |

#### 2.3 Order Management — P0
| Requirement | Status (Web) | Status (Mobile) | Current State & Gap |
|---|---|---|---|
| View all seller orders | ✅ Implemented | 🟡 Legacy | Web `SellerOrdersTab.jsx` (`GET /vendors/my/orders`) with search, filters, pagination. |
| View order details | 🟡 Partial | 🟡 Legacy | Web modal shows order #, address, shipping, notes — **omits item list, pricing breakdown, payment status, and customer phone/email** (`myOrderDetail` API unused). |
| Accept or reject orders | ✅ Implemented | 🟡 Legacy | Web `Confirm Order` / `Cancel Order` (add mandatory reject reason modal). |
| Process orders / Update order status | ✅ Implemented | 🟡 Legacy | `CONFIRMED` -> `PACKED` -> `SHIPPED` -> `DELIVERED` + `sellerNotes`. |
| Mark orders as packed | ✅ Implemented | ❌ Missing | Web `Mark Packed` (`PACKED`). |
| Mark orders as shipped | ✅ Implemented | 🟡 Legacy | Web `Save Tracking & Mark Shipped` (`SHIPPED`). |
| Add shipment tracking ID | ✅ Implemented | ❌ Missing | Web modal saves `carrier`, `trackingNumber`, `trackingUrl` on `SHIPPED` (also allow editing tracking after `SHIPPED`). |
| View shipping partner details | 🟡 Partial | 🟡 Legacy | Free-text carrier/tracking only on Web; no courier integration. |
| Handle cancellation requests | 🟡 Partial | 🟡 Legacy | Direct seller cancel exists; no customer cancellation-request queue. |
| Manage return requests | ✅ Implemented | ❌ Missing | Web `SellerReturnsTab.jsx` (`GET /vendors/my/returns`, Accept/Reject with reason). |
| Respond to refund requests | 🟡 Partial | ❌ Missing | Return approval queues `Refund` `PENDING`, but no refund completion/partial-refund workflow or Razorpay execution. |
| Download order invoices | ❌ Missing | ❌ Missing | `invoicePdf.service.js` only exposed under `/admin/orders/:id/invoice/download`, not `/vendors/my/orders/:id/invoice`. |

#### 2.4 Inventory Management — P0
| Requirement | Status (Web) | Status (Mobile) | Current State & Gap |
|---|---|---|---|
| Manage product stock | ✅ Implemented | 🟡 Legacy | Web `SellerProductsTab.jsx` (`stock.track`, `stock.available`, stock filter). |
| Update stock quantity | ✅ Implemented | ❌ Missing | Web edit modal (needs `InventoryMovement` audit record on update). |
| Receive low-stock alerts | 🟡 Partial | ❌ Missing | Web `SellerOverviewTab` + `SellerNotificationsTab` (missing `reorderLevel` UI input). |
| Receive out-of-stock alerts | 🟡 Partial | ❌ Missing | Filterable in `SellerProductsTab`, no dedicated out-of-stock alert trigger/badge. |
| View stock history | ❌ Missing | ❌ Missing | `InventoryMovement` exists in backend, with **no seller API or UI**. |
| Manage SKUs | ❌ Missing | ❌ Missing | Missing at product & variant level. |
| Manage variant-wise stock | 🟡 Partial | ❌ Missing | Editable in `SellerProductsTab.jsx`, **but `checkout.service` / `inventory.service` never reserve/deduct `variants[].stock`!** |

#### 2.5 Earnings & Payouts — P0
| Requirement | Status (Web) | Status (Mobile) | Current State & Gap |
|---|---|---|---|
| View total sales | ✅ Implemented | 🟡 Legacy | Web `SellerEarningsTab.jsx` `Gross Sales`. |
| View platform commission deductions | ✅ Implemented | ❌ Missing | Web `SellerEarningsTab.jsx` `Platform Commission` + ledger rows. |
| View net earnings | 🟡 Partial | ❌ Missing | Shown via `availableBalance` + `settled`, add explicit `Net Earnings` KPI card. |
| View pending earnings | ❌ Missing | ❌ Missing | Add `Pending / Unsettled Earnings` (orders placed/shipped not yet delivered or payouts in processing). |
| View available balance | ✅ Implemented | ❌ Missing | Web `SellerEarningsTab.jsx` `Available Payout`. |
| Request a payout | ❌ Missing | ❌ Missing | Read-only payout history only; add `POST /vendors/my/payouts/request` + Request Payout modal. |
| Manage bank account details | ✅ Implemented | ❌ Missing | Web `SellerSettingsTab.jsx` (fix `****last4` masked prefill bug so saving unrelated settings doesn't overwrite account number). |
| View payout history | ✅ Implemented | ❌ Missing | Web `SellerEarningsTab.jsx` `Settlement & Payout History`. |
| View transaction history | ✅ Implemented | ❌ Missing | Web `SellerEarningsTab.jsx` `Order Earnings Ledger`. |
| Download earnings reports | ❌ Missing | ❌ Missing | Add CSV/PDF export endpoint & button in `SellerEarningsTab.jsx`. |

#### 2.6 Store Management — P0
| Requirement | Status (Web) | Status (Mobile) | Current State & Gap |
|---|---|---|---|
| Set store name | ✅ Implemented | 🟡 Legacy | Web `VendorRegisterPage` & `SellerSettingsTab`. |
| Upload store logo | ✅ Implemented | ❌ Missing | Web `SellerSettingsTab` R2 upload. |
| Upload store banner | ✅ Implemented | 🟡 Legacy | Web `SellerSettingsTab` R2 upload. |
| Add store description | ✅ Implemented | 🟡 Legacy | Web `VendorRegisterPage` & `SellerSettingsTab`. |
| Manage store address | ✅ Implemented | 🟡 Legacy | Web `VendorRegisterPage` & `SellerSettingsTab`. |
| Manage contact information | ✅ Implemented | 🟡 Legacy | Web `VendorRegisterPage` & `SellerSettingsTab`. |
| Add business details | 🟡 Partial | 🟡 Legacy | Web `SellerSettingsTab` cannot edit `businessType`, `ownerName`, or upload `kybDocs`; Mobile `seller-apply` omits `commerce` businessType. |
| Add GST number, where applicable | ✅ Implemented | 🟡 Partial | Web `VendorRegisterPage` + `SellerSettingsTab`; Mobile `seller-apply` only. |
| Manage bank details | ✅ Implemented | ❌ Missing | Web `VendorRegisterPage` + `SellerSettingsTab`. |
| Configure store policies | ✅ Implemented | ❌ Missing | Web `SellerSettingsTab`. |
| Configure return and refund policy | ✅ Implemented | ❌ Missing | Web `SellerSettingsTab` (`acceptsReturns`, `returnWindowDays`, `returnPolicy`). |
| Configure shipping policy | ✅ Implemented | 🟡 Legacy | Web `SellerSettingsTab` (`shippingPolicy`). |
| Set store availability/opening status | ✅ Implemented | 🟡 Legacy | Web `isOpen` toggle in header/settings (add `hours` weekly schedule UI). |

#### 2.7 Customer Interaction — P0
| Requirement | Status (Web) | Status (Mobile) | Current State & Gap |
|---|---|---|---|
| View product reviews | 🟡 Partial | ❌ Missing | Web `SellerReviewsTab.jsx` shows buyer, order #, rating, text — **missing product name/item reviewed**. |
| Reply to reviews | ✅ Implemented | ❌ Missing | Web `SellerReviewsTab.jsx` -> `POST /vendors/my/reviews/:id/reply`. |
| View customer questions | ❌ Missing | ❌ Missing | No Q&A model, API, or UI. |
| Respond to product queries | ❌ Missing | ❌ Missing | No Q&A reply API or UI. |
| View relevant customer/order details | 🟡 Partial | 🟡 Legacy | Web `SellerOrdersTab` omits customer phone/email inside modal; `SellerReviewsTab` doesn't link to order. |
| Manage customer complaints related to the seller | ❌ Missing | ❌ Missing | `SupportTicket` restricts non-admins to `user === req.user.id`; add `vendorId` + seller support inbox. |

---

### §3. Admin Panel — Productivity & Automation (P1)

| Category | Requirement | Status | Current State & Gap |
|---|---|---|---|
| **3.1 Analytics & Reports** | Seller-wise revenue reports | ❌ Missing | Only client-side top-5 on Dashboard; `GET /analytics/restaurants/:id` unused. |
| | Category-wise sales reports | ❌ Missing | No backend aggregation or UI. |
| | Profit and loss reports | ❌ Missing | No COGS/fee P&L aggregation or UI. |
| | Commission analytics | ❌ Missing | No commission breakdown by time/seller/category. |
| | Custom date-range reports | ❌ Missing | No date-range picker or report endpoints. |
| | Export reports (PDF/Excel/CSV) | 🟡 Partial | Only Sellers CSV export (`Restaurants.jsx`) & single invoice PDF. |
| **3.2 Smart Notifications** | New seller registration alerts | ❌ Missing | No admin notification created on `POST /vendors/apply`. |
| | New order notifications | 🟡 Partial | `AdminLayout` polls every 12s for `PENDING` (misses V2 `PLACED`; no Socket.IO). |
| | Low-stock alerts | ❌ Missing | Only notifies seller in backend; not surfaced to Admin. |
| | Payout request alerts | ❌ Missing | No payout request flow yet. |
| | Payment failure alerts | ❌ Missing | No failed payment alerts or dashboard feed. |
| | Email notifications | 🟡 Stub | `email.worker.js` logs only; workers disabled in `server.js:67`. |
| | SMS notifications | 🟡 Stub | `sms.worker.js` logs only; workers disabled in `server.js:67`. |
| | WhatsApp notifications | ❌ Missing | No provider integration or templates. |
| **3.3 Workflow Automation** | Automatic commission calculation | 🟡 Partial | Runs on `DELIVERED` in `ledger.service.js`, not at checkout/settlement UI. |
| | Automatic seller earnings calculation | 🟡 Partial | Ledger credits `VENDOR_PAYABLE` on delivery; missing payout scheduling. |
| | Automatic invoice generation | ❌ Missing | Manual button per order in `LiveOrders.jsx` only. |
| | Automatic order status notifications | 🟡 Partial | `order.service` queues `'order-status-changed'` while disabled `notification.worker` expects `'order-status'`. |
| | Automatic low-stock notifications | 🟡 Partial | Backend seller-only notification on `commitReservation`. |
| | Scheduled reports | ❌ Missing | No cron/scheduled report jobs. |
| **3.4 Security & Fraud** | Detect suspicious order patterns | ❌ Missing | Not implemented. |
| | Flag fake / duplicate accounts | ❌ Missing | Not implemented. |
| | Track login activity | ❌ Missing | No login audit log or IP/device tracking. |
| | Maintain admin activity logs | ✅ Implemented | `AuditLogs.jsx` + `AuditLog` (fix `at` vs `createdAt` display bug). |
| | Maintain seller activity logs | 🟡 Partial | Backend `audit.service.js` logs some seller events, but `AuditLogs.jsx` labels everything `'Platform Admin'` with no seller filter. |
| | Monitor failed payments | ❌ Missing | No admin failed-payments endpoint/view. |
| **3.5 Support & Disputes** | Customer support tickets | ❌ Missing (UI) | Backend `/api/v1/support` exists (fix role check), zero Admin UI. |
| | Seller support tickets | ❌ Missing | Schema allows `restaurant_owner`, zero UI or `merchant_owner` support. |
| | Order dispute management | ❌ Missing | No dispute model/workflow. |
| | Refund dispute resolution | ❌ Missing | No dispute escalation workflow. |
| | Internal admin notes | ❌ Missing | No internal admin notes field on Order/Vendor/Ticket or UI. |

---

### §4. Seller Panel — Productivity & Automation (P1)

| Category | Requirement | Status | Current State & Gap |
|---|---|---|---|
| **4.1 Bulk Management** | Bulk product upload (CSV/Excel) | ❌ Missing | No upload template, validation, or bulk create endpoint. |
| | Bulk product editing | 🟡 Stub | `SellerProductsTab.jsx` renders row checkboxes (`selectedIds`) with zero bulk action buttons. |
| | Bulk price updates | ❌ Missing | No bulk price endpoint/UI. |
| | Bulk stock updates | ❌ Missing | No bulk stock endpoint/UI. |
| | Bulk order status updates | ❌ Missing | Admin has `bulkUpdateOrderStatus`, Seller does not. |
| | Bulk invoice download | ❌ Missing | No seller invoice endpoint or ZIP download. |
| **4.2 Business Analytics** | Product-wise profit estimates | ❌ Missing | No `costPricePaise` field on `VendorListing`. |
| | Daily, weekly, monthly sales | 🟡 Partial | Web `SellerOverviewTab` has `7d/30d/90d` daily bars only; no weekly/monthly views. |
| | Conversion tracking | ❌ Missing | No product view vs add-to-cart vs purchase analytics. |
| | Best-selling products | ✅ Implemented | Web `SellerOverviewTab.jsx` (`topProducts`). |
| | Revenue comparison | ❌ Missing | No period-over-period delta (`vs previous 30d`). |
| | Return-rate analytics | 🟡 Partial | Counts pending returns & refund total; no return-rate % or per-product returns. |
| **4.3 AI Product Assistant** | Generate descriptions, SEO titles, keywords, remove bg, suggest category, improve listings | ❌ Missing | Zero AI endpoints or UI anywhere. |
| **4.4 Smart Inventory** | Auto-deduct stock on confirm/reserve | 🟡 Partial | Server reserves on checkout & commits on confirm/webhook (missing variant stock + webhook wiring). |
| | Configure stock thresholds | 🟡 Stub | `reorderLevel` in `SellerProductsTab` state, missing JSX input. |
| | Send restock reminders | 🟡 Partial | Passive dashboard strip + notifications only. |
| | Maintain inventory movement history | ❌ Missing | Backend `InventoryMovement` exists; no seller API or UI. |
| | Send variant-wise stock alerts | ❌ Missing | Listing-level only. |
| **4.5 Shipping Automation** | Generate labels, AWB/tracking, courier partners, pickups, shipping rates | ❌ Missing | Manual text inputs only in `SellerOrdersTab.jsx`. |
| | Track shipments | 🟡 Partial | Seller saves tracking URL/ID, **customer `OrderDetailPage.jsx` does not display it**. |
| **4.6 Communication** | Seller-customer chat, quick-reply templates, WhatsApp order alerts, enquiry management, automated review reminders | ❌ Missing | Not implemented anywhere. |

---

### §5. Future Enhancements (P2)

| Feature | Status | Current State in Codebase |
|---|---|---|
| Multi-warehouse management | ❌ Missing | Single address per `Vendor` (though owner can own multiple `Vendor` stores). |
| Seller subscription plans | ❌ Missing | No plan model or billing. |
| Seller membership tiers | ❌ Missing | No tier model. |
| Affiliate system | 🟡 Stub | Mobile `profile.tsx` shows hardcoded `FTAFAT150` alert; no backend. |
| Loyalty points | ❌ Missing | Not implemented. |
| Customer wallet | 🟡 Stub | Mobile `profile.tsx` shows hardcoded `₹0` alert; `refundTo: 'WALLET'` in schema only. |
| Abandoned cart recovery | ❌ Missing | Web cart is `localStorage`-only; `cartApi` unused. |
| Flash-sale scheduler | 🟡 Stub | Mobile `flashDeal.store.ts` is client state; no backend scheduler. |
| Product recommendation engine | 🟡 Partial | Basic category similarity & rating sort (`searchApi.recommended` unused on web). |
| Multi-language support | ❌ Missing | Hardcoded English (`lang="en"`). |
| Multi-currency support | ❌ Missing | Hardcoded INR / paise (`₹`). |
| PWA support | ❌ Missing | No web manifest, `vite-plugin-pwa`, or service worker in `web/`. |

---

### §6. Backend, Database, Security & Customer Marketplace Architecture

| Requirement | Status | Current State & Gap |
|---|---|---|
| **6.1 Auth & RBAC** | 🟡 Partial | Google OAuth + JWT refresh rotation works; password reset/email auth missing (if needed); `admin.routes.js` & `support.service.js` break granular admin roles; seller ownership missing on `checkout/sessions/:id` & `payments/confirm`. |
| **6.2 Order Architecture** | 🟡 Partial | `CheckoutSession` -> seller `Order` sub-orders works for `items` payload, **but** Web cart is `localStorage`-only, mobile uses legacy `/orders`, fees/tax/coupons are misallocated per sub-order, and partial item-level cancellation/return is missing. |
| **6.3 Financial Operations** | 🟡 Partial | `LedgerEntry` & `Settlement` exist, **but** webhook route is miswired, `Payment` doc isn't saved at checkout, `recordOrderRefund` is never called, Razorpay refund isn't executed, and `CheckoutSession` Razorpay call has `amountPaise` bug. |
| **6.4 Inventory Consistency** | 🟡 Partial | Listing `stock.available` uses atomic `$inc`, **but** `createSession` lacks MongoDB transaction, `variants[].stock` is never checked/decremented, expired `CheckoutSession` stock isn't released, and `order.service.cancelOrder` doesn't release stock. |
| **6.5 Security & Operations** | 🟡 Partial | Helmet, CORS, rate-limit, sanitization, and R2 upload validation (on vendor upload) exist. Missing: avatar mimetype validation, real `/health` DB readiness check, BullMQ/Redis setup, automated DB backups & error monitoring (Sentry), and dead `cloudinary.client.js` cleanup. |
| **Customer Marketplace Gaps** | 🟡 Partial | Web `ProductPage` lacks reviews & Q&A; `CartPage` lacks seller grouping & loses variant/color; `OrderDetailPage` lacks `CONFIRMED`/`PACKED`/`SHIPPED` steps, courier tracking display, return/refund status view, invoice download, and order review form; Web lacks Wishlist; Mobile lacks V2 commerce browse/cart/checkout & returns. |

---

## 4. Detailed Phased Implementation Plan

### Phase 0 — Critical Bug Fixes & Stabilization (Must Do First)
**Goal:** Make existing checkout, payments, webhooks, admin controls, and seller flows reliable and secure without breaking live data.

1. **Fix Payment Webhook & Middleware Order (`backend`)**
   - **Files:** `backend/src/app.js`, `backend/src/modules/payments/payment.routes.js`, `backend/src/modules/payments/payment.service.js`
   - **Changes:**
     - Mount `express.json({ verify: (req, _res, buf) => { req.rawBody = buf.toString('utf8'); } })` or handle `/api/v1/payments/webhook` before `express.json()` so HMAC signature verification checks the exact raw payload.
     - Route `POST /api/v1/payments/webhook` to `paymentController.handleWebhook` -> `paymentService.processWebhookEvent` (using `WebhookEvent` idempotency, transitioning `CheckoutSession` & `Order`s to `PLACED`/`PAID`, creating `Payment` records, and calling `inventoryService.commitReservation`).
     - In `paymentService.confirmPayment`: make signature verification mandatory for `ONLINE` orders, verify `session.userId.toString() === userId`, and make stock commit idempotent (only commit if `session.status === 'PAYMENT_PENDING'`).
2. **Fix Checkout Splitting, Razorpay Order Creation & Coupons (`backend`)**
   - **Files:** `backend/src/modules/checkout/checkout.service.js`, `backend/src/modules/coupons/coupon.service.js`, `backend/src/modules/coupons/coupon.model.js`
   - **Changes:**
     - Fix `razorpayClient.createOrder({ amount: totalPaise, receipt: ... })` (instead of `amountPaise`).
     - Replace hardcoded `discountPaise = couponCode ? 5000 : 0` with real `couponService.validateCoupon` supporting both `Vendor` and `Restaurant`. Allocate coupon discounts proportionally across seller sub-orders.
     - Split/allocate `deliveryPaise` and `packagingPaise` cleanly (e.g., per seller sub-order or proportional/platform-level) instead of duplicating full session delivery fee onto every vendor order.
     - Compute per-item GST from `CatalogItem.tax.gstPercent` (fallback `FeeConfig.taxPercent`), and compute `pricing.commissionPaise` & `pricing.vendorPayablePaise` at checkout time.
     - Wrap `reserveStock` + `CheckoutSession.save()` + `Order.insertMany()` in a Mongoose `ClientSession` transaction (with compensating `releaseReservation` fallback on standalone Mongo).
     - Add TTL/expiry sweep (via `Outbox`/cron worker) to expire unpaid `CheckoutSession`s after `expiresAt` and call `inventoryService.releaseReservation`.
3. **Fix Broken Backend Routes & Role Checks (`backend`)**
   - **Files:** `backend/src/modules/catalog/catalog.routes.js`, `catalog.controller.js`, `backend/src/modules/admin/admin.routes.js`, `backend/src/modules/support/support.service.js`, `backend/src/modules/delivery/delivery.service.js`, `backend/src/modules/orders/order.service.js`, `backend/src/modules/users/user.routes.js`
   - **Changes:**
     - Implement `createMasterItem`, `createVendorItem`, `createListing`, `updateListing` on `CatalogController` and remove duplicate `createCategory`.
     - Reorder `PUT /admin/hero-configs/reorder` above `PUT /admin/hero-configs/:id` in `admin.routes.js`.
     - Replace `requireRole([ROLES.ADMIN])` in `admin.routes.js` with granular `requirePermission(...)` per route group; update `support.service.js` to use `['admin', 'super_admin', 'support_admin', 'ops_admin']` and add `'merchant_owner'` to `SupportTicket.messages[].senderRole`.
     - Fix `admin.service.js:getDashboardOverview` V2 statuses & `analytics.service.js` `pricing.totalPaise ?? totalAmount`.
     - Fix `admin.service.js:sendNotificationBroadcast` `owners` filter to include `merchant_owner`.
     - Call `ledgerService.recordOrderDelivered(order)` when `delivery.service.js` marks an order `DELIVERED`.
     - Call `inventoryService.releaseReservation` when `order.service.js:cancelOrder` cancels a `PLACED`/`PAYMENT_PENDING` V2 order.
     - Add mimetype & size validation to `/users/me/avatar`; remove dead `cloudinary.client.js`.
4. **Fix Admin Panel Wiring Bugs (`admin/src`)**
   - **Files:** `admin/src/pages/Coupons.jsx`, `RemoteConfig.jsx`, `Dashboard.jsx`, `LiveOrders.jsx`, `MasterData.jsx`, `Catalog.jsx`, `AuditLogs.jsx`, `Restaurants.jsx`, `admin/src/context/AppContext.jsx`
   - **Changes:**
     - Map `Coupons.jsx` payload to `{ value: ... }` matching `coupon.service.js`.
     - Remove undefined `toggleRainSurge` in `Dashboard.jsx` (wire to `FeeConfig.surgeFee` or `RemoteConfig`).
     - Pass `reason` in `AppContext.jsx:updateOrderStatus(orderId, status, reason)`.
     - Wire `MasterData.jsx` dietary/reason create & delete to `api.createMaster` / `api.deleteMaster`.
     - Include `gstPercent` in `Catalog.jsx:saveProduct`.
     - Read `log.at || log.createdAt` in `AuditLogs.jsx`.
     - Update `Restaurants.jsx` `Add Seller` & `Add Product` to target `Vendor` / `VendorListing` instead of legacy `Restaurant` / `MenuItem`.
5. **Fix Web Cart Options & Multi-Order Redirect (`web/src`)**
   - **Files:** `web/src/stores/cart.store.js`, `web/src/pages/ProductPage.jsx`, `web/src/pages/CheckoutPage.jsx`
   - **Changes:**
     - Preserve `variantId`, `variantName`, `color` in cart item keys and checkout payload.
     - On multi-seller checkout returning multiple `orders`, navigate to `/orders?checkout=${session._id}` or a dedicated multi-order confirmation summary instead of `orders[0]._id`.

---

### Phase 1 — Core Multi-Vendor Marketplace Completion (P0)
**Goal:** Complete every P0 requirement for Admin, Seller, and Customer operations.

1. **Persistent Multi-Seller Cart & Variant-Aware Checkout**
   - **Backend:** Upgrade `backend/src/modules/cart/cart.model.js` & `cart.service.js` to support V2 multi-seller `items` (`vendorId`, `listingId`, `variantName`, `color`, `quantity`) grouped by seller on `GET /api/v1/cart`. Support `variants[].stock` atomic reserve/commit/release in `inventory.service.js`.
   - **Web (`web/src`):** Sync `useCartStore` with `cartApi` when authenticated (merging guest `localStorage` cart on login), group items by seller store in `CartPage.jsx` with per-seller subtotals, and pass `variant` + `deliveryInstructions` to `checkoutApi.createSession`.
2. **Commission, Ledger & Seller Payout Workflow**
   - **Backend:**
     - Add `defaultCommissionPercent` & `defaultCommissionFlatPaise` to `FeeConfig`.
     - Add `PATCH /api/v1/admin/sellers/:vendorId/commission` and `GET /api/v1/admin/sellers/:vendorId/earnings`.
     - Add `Settlement` workflow endpoints:
       - Seller: `POST /api/v1/vendors/my/payouts/request` (validates available ledger balance >= minimum payout, checks verified bank/UPI, creates `Settlement` in `REQUESTED` status).
       - Admin: `GET /api/v1/admin/payouts`, `POST /api/v1/admin/payouts`, `POST /api/v1/admin/payouts/:id/approve`, `POST /api/v1/admin/payouts/:id/reject`, `POST /api/v1/admin/payouts/:id/mark-paid` (writes `LedgerEntry` `PAYOUT` debit idempotently).
     - Add `GET /api/v1/admin/payments` for payment transaction history.
   - **Admin UI (`admin/src`):** Add **Payouts & Settlements** page (`Payouts.jsx`), **Payments** tab/page, global commission config in `RemoteConfig.jsx`, and seller commission + earnings tab in `Restaurants.jsx`.
   - **Web Seller UI (`web/src`):** Add **Request Payout** modal & `Pending Payouts` / `Net Earnings` KPIs in `SellerEarningsTab.jsx` and `SellerOverviewTab.jsx`; fix `****` bank account masked prefill in `SellerSettingsTab.jsx`.
3. **Complete Admin Seller, Product & Customer Governance**
   - **Backend:**
     - Seller suspend/reactivate endpoints (`POST /api/v1/admin/sellers/:vendorId/suspend|reactivate`) updating `approval.status` & `isActive`.
     - Seller KYB document upload (`/vendors/my/kyb-docs`) & Admin verification endpoint.
     - Product approval workflow (`approvalStatus`: `pending|approved|rejected`, `isFeatured`, `Brand` CRUD `/api/v1/admin/brands`).
     - Customer detail endpoints (`GET /api/v1/admin/users/:userId/detail` with addresses + order history) and Review moderation (`GET /api/v1/admin/reviews`, `PATCH /api/v1/admin/reviews/:id/visibility`).
   - **Admin UI (`admin/src`):**
     - `Restaurants.jsx` (rename/align nav to Sellers): tabs for `All / Pending / Suspended`, Seller Detail Drawer with **Profile, KYC/KYB Docs, Commission, Products, Orders, Earnings**.
     - `Catalog.jsx`: Subcategory (`parentId`) tree UI, Brands tab, Product Approval queue, Structured Variants editor, Featured toggle, Out-of-Stock/Low-Stock filter tabs, and route `GroceryProducts.jsx` if grocery vertical stays active.
     - `Users.jsx`: Customer Detail Drawer with addresses, order history, and block/unblock controls.
     - New `Reviews` moderation view & `Settings` persistence (`PlatformSettings` API for website name, logo/favicon R2 upload, payment methods, shipping rules, legal pages).
4. **Complete Seller Panel P0 Gaps (`web/src` & `backend`)**
   - **Backend:**
     - Add `sku`, `weightGrams`, `dimensions` (`l`, `w`, `h`), and `specifications` (`[{ key, value }]`) to `CatalogItem` / `vendor.validation.js` / `vendor.service.js`.
     - Add `GET /api/v1/vendors/my/orders/:orderId/invoice` (reusing `invoicePdf.service.js`).
     - Add `GET /api/v1/vendors/my/inventory/movements` and record `InventoryMovement` whenever seller edits stock in `updateSellerProduct` or `adjustStock`.
     - Add `ProductQuestion` model & endpoints (`/catalog/products/:id/questions`, `/vendors/my/questions`, `/vendors/my/questions/:id/answer`).
     - Expose `productName`/`productImage` in `GET /vendors/my/reviews`.
   - **Web Seller UI (`web/src/components/vendor/*`):**
     - `SellerOverviewTab.jsx`: Add `Recent Orders`, `Available Balance`, `Pending Payouts`, `Total Products (Active + Draft)`, replace static `MiniSparkline` with real trend data.
     - `SellerProductsTab.jsx`: Add hierarchical Category -> Subcategory picker, SKU input, `unit`, `gstPercent`, `reorderLevel` inputs, specifications editor, weight/dimensions inputs, and `approvalStatus` badge.
     - `SellerOrdersTab.jsx`: Render full order items, pricing breakdown, payment status, customer contact, rejection reason prompt, and **Download Invoice** button.
     - `SellerReviewsTab.jsx`: Show product name/thumbnail + Customer Q&A sub-tab.
     - New **Inventory History** sub-tab/drawer showing `InventoryMovement` logs.
5. **Customer Storefront P0 Gaps (`web/src`)**
   - `OrderDetailPage.jsx`: Support full V2 timeline (`PLACED`, `CONFIRMED`, `PACKED`, `SHIPPED`, `DELIVERED`), display `order.shipping` tracking card + link, show `returnRequest` & `refund` status badges, add **Download Invoice**, **Submit Review** form, and **Cancel/Return** flows cleanly.
   - `ProductPage.jsx`: Render Product Reviews (avg rating, distribution, seller replies) and Product Q&A section; add Wishlist button (`POST/DELETE /users/me/wishlist`).

---

### Phase 2 — Business Operations & Automation (P0/P1)
**Goal:** Automate daily marketplace operations: returns/refunds, notifications, reports, GST invoices, and support.

1. **End-to-End Return, Refund & Cancellation Automation**
   - **Backend:**
     - When Admin or Seller approves a return/refund: execute `razorpayClient.createRefund`, save `Refund` doc with gateway ID, call `ledgerService.recordOrderRefund(order, amountPaise)` (debiting seller payable / platform), optionally restock `VendorListing` via `inventoryService.adjustStock`, and update `order.payment.refundedPaise` & `order.refund.status`.
     - Add customer cancellation request flow for orders already `CONFIRMED`/`PACKED` (seller approves/rejects).
   - **Admin UI:** Add **Returns & Refunds** queue in `LiveOrders.jsx` (or dedicated `ReturnsRefunds.jsx` page) with return photos, policy check, and one-click Razorpay refund execution.
2. **Real Background Workers & Multi-Channel Notifications**
   - **Backend:**
     - Decide between real Redis + BullMQ (`ioredis` + `bullmq`) or MongoDB-backed Outbox scheduler (`node-cron` / worker process) and remove silent no-op mocks in `queue.js` / `server.js`.
     - Integrate real Email provider (Nodemailer/SMTP or Resend/SES) in `email.worker.js` — including emailing generated PDF invoices on `sendInvoice`.
     - Integrate SMS provider (MSG91/Twilio) in `sms.worker.js` and WhatsApp Business API (Interakt/Gupshup/Meta Cloud API) in new `whatsapp.client.js`.
     - Emit Admin notifications (in-app + Socket.IO) on new seller application, new order (`PLACED`), payout request, low stock, and payment failure.
   - **Admin UI:** Real-time Socket.IO listener in `AdminLayout.jsx`, Notification Templates & Provider Config tab, and Admin Alerts feed.
3. **Analytics, Reports, GST & Exports**
   - **Backend:**
     - Fix `invoicePdf.service.js` to compute CGST+SGST (intra-state) vs IGST (inter-state) using vendor state vs delivery state and per-item `gstPercent`. Auto-generate invoice on `DELIVERED` (or `PLACED` if configured).
     - Add `/api/v1/admin/reports/*`: seller-wise revenue, category-wise sales, commission analytics, P&L summary, custom `from`/`to` date ranges, and CSV/Excel/PDF export.
     - Add seller `GET /api/v1/vendors/my/reports/earnings?format=csv` and period-over-period comparisons (`vs previous period`) + return-rate % in `getSellerAnalytics`.
   - **Admin & Seller UI:** Add **Reports & Analytics** page in `admin/src` with date-range picker & export buttons; add comparison deltas & export button in `web/src`.
4. **Support Tickets, Seller Complaints & Review Moderation**
   - **Backend:** Scope `SupportTicket` with optional `vendorId` and `orderId` so sellers can view/reply to store-related complaints under `/vendors/my/tickets`, and admins see all customer & seller tickets + internal `adminNotes`.
   - **Admin & Seller UI:** Add `Support.jsx` page in `admin/src` (Customer Tickets, Seller Tickets, Disputes, Internal Notes) and Support/Complaints view in `web/src` Seller Dashboard + Customer `AccountPage.jsx`.

---

### Phase 3 — Productivity & Automation (P1)
**Goal:** Reduce manual seller and admin workload at scale.

1. **Bulk Operations (Seller & Admin)**
   - **Backend:** `POST /api/v1/vendors/my/products/bulk-upload` (CSV/Excel parser with row-level validation report), `PATCH /api/v1/vendors/my/products/bulk-update` (price, stock, status), `PATCH /api/v1/vendors/my/orders/bulk-status`, `GET /api/v1/vendors/my/orders/bulk-invoice` (merged PDF or ZIP).
   - **Web Seller UI:** Wire existing `selectedIds` checkboxes in `SellerProductsTab.jsx` to bulk edit/price/stock/status bar; add CSV Import modal; add bulk select & actions in `SellerOrdersTab.jsx`.
2. **Shipping & Courier Partner Automation**
   - **Backend:** Create `src/integrations/shipping.client.js` (e.g., Shiprocket / Delhivery adapter) + webhook for tracking updates. Endpoints to calculate shipping rates (using product `weightGrams` & `dimensions`), generate AWB, download shipping label PDF, schedule pickup, and auto-sync shipment status (`SHIPPED` -> `OUT_FOR_DELIVERY` -> `DELIVERED`).
   - **Seller & Customer UI:** One-click "Ship with Courier / Generate AWB & Label" in `SellerOrdersTab.jsx`; live shipment tracking timeline in `OrderDetailPage.jsx`.
3. **AI Product Assistant**
   - **Backend:** Create `src/modules/ai/ai.routes.js` & `ai.service.js` (Gemini/OpenAI API for description, SEO title, keywords, category suggestion, listing quality audit; optional image background-removal provider). Rate-limited per seller.
   - **Web Seller UI:** "Generate with AI" assistant buttons inside `SellerProductsTab.jsx` product modal.
4. **Security, Audit & Fraud Monitoring**
   - **Backend:** `LoginEvent` / security audit logging on auth (`IP`, `userAgent`, `status`), suspicious order/duplicate account detection rules, failed payment monitor (`GET /api/v1/admin/security/failed-payments`, `/login-activity`), and seller activity log endpoint (`GET /api/v1/admin/audit-logs?actorRole=merchant_owner`).
   - **Admin UI:** Enhance `AuditLogs.jsx` with `Admin Logs`, `Seller Logs`, `Login Activity`, and `Fraud Alerts / Failed Payments` tabs.
5. **Seller-Customer Chat & Automated Review Reminders**
   - **Backend:** `Conversation` & `Message` models + Socket.IO real-time chat (masking phone/email per privacy rules), quick-reply templates per seller, and post-delivery scheduled review reminder job.
   - **Web UI:** Chat drawer on `OrderDetailPage.jsx` / `ProductPage.jsx` and Messages tab in `VendorDashboardPage.jsx`.

---

### Phase 4 — Scale & Future Enhancements (P2 — Web, Backend & Admin)
**Goal:** Introduce scale and growth capabilities across `backend/`, `admin/`, and `web/` (mobile `frontend/` remains deferred until explicitly scheduled).

1. **P2 Marketplace Growth Features (`backend/`, `admin/`, `web/`):**
   - **Flash-Sale Scheduler:** `FlashSale` model + timed job + Admin scheduler page + storefront countdown banner in `web/`.
   - **Customer Wallet & Loyalty Points:** `Wallet` + `WalletTransaction` ledger + loyalty earn/burn rules at checkout + Web Account/Admin UI.
   - **Abandoned Cart Recovery:** Track server-side `Cart` `updatedAt` + automated email/WhatsApp nudge job.
   - **Multi-Warehouse Inventory:** `Warehouse` model per `Vendor` + per-warehouse stock allocation in Seller Dashboard & Checkout.
   - **Seller Subscription Plans & Membership Tiers:** `SubscriptionPlan` + recurring billing + tier-based commission discounts in Admin & Seller Dashboard.
   - **Affiliate / Referral System:** Real `Referral` tracking + reward credit on first delivered order.
   - **Recommendation Engine, i18n, Multi-Currency & PWA:** Co-purchase/trending scoring, `react-i18next` localization, currency formatter abstraction, and `vite-plugin-pwa` manifest + service worker for `web/`.
2. **Deferred (Later, When Mobile Scope Opens):**
   - Mobile App (`frontend/`) V2 commerce cart/checkout (`/checkout/sessions`) and V2 Seller Dashboard parity.

---

## 5. Key Database & Model Changes Summary

| Model / File | Planned Changes |
|---|---|
| `Vendor` (`vendor.model.js`) | Add `approval.kybDocs` verification status per doc; `commission.mode` (`percent`/`flat`/`hybrid`); `settings.minPayoutPaise`; `ratingCount`/SLA stats. |
| `CatalogItem` (`catalogItem.model.js`) | Add `sku`, `weightGrams`, `dimensions: { l, w, h }`, `specifications: [{ key, value }]`, `brandId` ref to new `Brand` model. |
| `VendorListing` (`vendorListing.model.js`) | Add `approvalStatus` (`pending`/`approved`/`rejected`), `rejectionReason`, `isFeatured`, `costPricePaise`, `variants[].sku` & `variants[].attributes`. |
| `Cart` (`cart.model.js`) | Refactor/extend for V2 multi-seller items (`vendorId`, `listingId`, `variantName`, `color`, `quantity`) without single-restaurant restriction. |
| `Order` (`order.model.js`) | Add `internalAdminNotes`, `cancellationRequest: { status, reason, requestedAt }`, `shipping.awb` / `labelUrl` / `pickupId`, item-level return/refund tracking if partial returns are enabled. |
| `Settlement` (`settlement.model.js`) | Add `REQUESTED` and `REJECTED` to `status` enum + `rejectionReason` + `requestedBy`. |
| `FeeConfig` (`feeConfig.model.js`) | Add `defaultCommissionPercent`, `defaultCommissionFlatPaise`, `gstSlabs`, `taxInclusive`, `shippingConfig`, `paymentMethodsConfig`. |
| `SupportTicket` (`ticket.model.js`) | Add `vendorId`, `orderId`, `disputeType`, `internalNotes`, and `'merchant_owner'` / `'support_admin'` to `senderRole` enum. |
| **New Models** | `Brand`, `PlatformSettings` (logo, favicon, legal docs, SMTP/SMS/WhatsApp config), `ProductQuestion`, `FlashSale`, `NewsletterSubscriber`, `WalletTransaction`, `Conversation`/`ChatMessage`, `LoginAudit`. |

---

## 6. Verification & Testing Plan

After each phase, verify with automated tests (`backend/npm test`) and end-to-end checks:
1. **Checkout & Order Splitting:** Cart with items from 2+ sellers + valid coupon -> creates 1 `CheckoutSession` and N `Order` sub-orders with accurate proportional coupon, delivery, tax, and commission; verify failed `Order.save()` rolls back reserved stock.
2. **Payment & Webhook Idempotency:** Trigger duplicate Razorpay webhook events (`payment.captured`) -> `WebhookEvent` ensures stock is committed only once and `Payment` + `Order` status become `PAID` / `PLACED`; verify invalid signature returns `400`/`401` and omits no verification when `razorpay_signature` is missing on `/payments/confirm`.
3. **Inventory Concurrency:** Concurrent `createSession` calls competing for the last 1 unit of a listing & variant -> exactly 1 succeeds and 1 receives `OUT_OF_STOCK`.
4. **Seller Isolation & RBAC (IDOR Checks):** Seller A cannot read/update/delete Seller B's products, orders, returns, invoices, or movements; `catalog_admin`, `finance_admin`, `support_admin` can access their permitted routes and are denied others.
5. **Refund & Ledger Integrity:** Seller approves return -> Razorpay refund executes -> `Refund` marked completed -> `LedgerEntry` debits seller payable -> `Settlement` payout cannot exceed available ledger balance.
6. **Frontend Build & Smoke Checks:** `npm run build` and `npm run lint` pass in `admin/` and `web/`, and `backend/` unit & integration tests (`npm test`) pass.
