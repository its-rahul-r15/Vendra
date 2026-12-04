# Implementation Plan: Firebase Google-Only Login & Seller Dashboard Fix

> **Scope:** `web/` (Customer & Seller Website) and `backend/` (Express + MongoDB API Server).
> **Auth Provider:** Firebase Authentication (Google Sign-In via `firebase/auth` on the web + `firebase-admin` token verification on the backend), per user instruction.
> **Status:** Approved implementation is in progress. Decisions and traceable requirements/tasks are recorded in `.github/implementation/`.

---

## 1. Audit Summary (What Exists Today & What Is Broken)

### 1.1 Tech Stack & Versions

| Layer | Technology & Verified Versions | Source |
| :--- | :--- | :--- |
| **Website (`web/`)** | React `19.3.1`, Vite `8.3.6`, Tailwind CSS `4.3.4` (`@tailwindcss/vite`), React Router DOM `7.18.5`, Zustand `5.0.16`, Axios `1.21.0`, Firebase JS SDK `11.10.0`, Lucide React `1.69.0`, Oxlint `1.90.0` | `web/package.json` |
| **Backend (`backend/`)** | Node.js + Express `4.22.3`, `express-async-errors` `3.1.1`, Mongoose `9.10.2` (MongoDB Atlas), `firebase-admin` `14.5.0`, `jsonwebtoken` `9.0.3`, `bcryptjs` `3.0.3`, `zod` `4.6.5`, `helmet` `8.3.0`, `express-rate-limit` `8.7.0`, `socket.io` `4.8.4`, `razorpay` `2.9.8`, `@aws-sdk/client-s3` `3.1169.0` (Cloudflare R2), `multer` `2.4.0`, `pdfkit` `0.20.2` | `backend/package.json` |
| **Testing (`backend/`)** | Jest `30.5.2`, Supertest `7.3.0` (`backend/tests/`) | `backend/package.json` |
| **Other Repo Clients** | `admin/` (Vite + React admin panel) and `frontend/` (Expo/React Native app) also call `backend/src/modules/auth/auth.routes.js` | `admin/src/context/AuthContext.jsx`, `frontend/services/auth.service.ts` |

### 1.2 Session & JWT Mechanism Today

1. **Access & Refresh Tokens (`backend/src/modules/auth/auth.service.js`):**
   - `accessToken`: HS256 JWT signed with `JWT_ACCESS_SECRET` (`{ id, role }`, default TTL `15m`).
   - `refreshToken`: HS256 JWT signed with `JWT_REFRESH_SECRET` (`{ id, jti }`, default TTL `30d`), SHA-256 hashed (`hashToken`) and stored in `User.refreshTokenHash`. Refresh rotation validates hash equality and clears `refreshTokenHash` on reuse (`REFRESH_TOKEN_REUSE`).
   - `refreshToken` is also set as an `httpOnly` cookie (`REFRESH_COOKIE_OPTIONS` in `auth.controller.js`) with `sameSite: 'strict'`, `secure: env.node.isProduction`, `path: '/api/v1/auth/refresh'`.
2. **Web Token Handling (`web/src/api/client.js`, `web/src/lib/config.js`):**
   - Stores both `vendra_access_token` and `vendra_refresh_token` in `localStorage`.
   - Sends `Authorization: Bearer <token>` on requests and `withCredentials: true`.
   - Auto-refreshes via `POST /auth/refresh` on `401` (currently skips `/auth/login`, `/auth/otp`, `/auth/refresh` — does **not** skip `/auth/google` or `/auth/logout`).
3. **Issues Found in Session Layer:**
   - Storing `refreshToken` in `localStorage` weakens XSS resilience when an `httpOnly` cookie already exists.
   - `REFRESH_COOKIE_OPTIONS` uses `sameSite: 'strict'` + `path: '/api/v1/auth/refresh'`; if `web` (e.g. `vendra-*.vercel.app`) and `backend` live on different domains/origins in production, `sameSite: 'strict'` blocks cookie delivery on cross-site requests and `clearCookie` on logout uses the same path restriction.
   - `POST /auth/logout` (`auth.routes.js`) uses `optionalAuthenticate`. If a user's 15m access token expired before clicking Sign Out, `req.user` is `undefined`, so `User.refreshTokenHash` is **not** cleared in DB unless refresh-token cookie/body fallback is checked.
   - `backend/src/app.js` `isOriginAllowed()` currently allows **any** `*.vercel.app` subdomain and allows all origins when `env.isDev` is true (`env.isDev` is undefined on `env`, where `env.node.isDevelopment` is the actual property, meaning `if (env.isDev)` is dead/falsy, while `*.vercel.app` is overly permissive).

### 1.3 Current Authentication Methods (End-to-End Inventory)

| Method | Backend Assets | Web Assets | Status Today |
| :--- | :--- | :--- | :--- |
| **Email/Phone + Password Login** | `POST /auth/login`, `loginSchema` (`auth.validation.js`), `loginWithPassword` (`auth.service.js`), `User.passwordHash`, `bcryptjs` | `LoginPage.jsx` (`tab === 'login'`), `VendorLoginPage.jsx`, `authApi.login`, `useAuthStore.login` | Active & primary in UI |
| **Self-Service Registration** | `POST /auth/register`, `registerSchema` (`auth.validation.js`), `register` (`auth.service.js`) | `LoginPage.jsx` (`tab === 'register'`), `VendorRegisterPage.jsx` (`mode === 'direct'` & `'application'`), `authApi.register`, `useAuthStore.register` | Active; **allows `role: 'restaurant_owner'` escalation** |
| **Phone / WhatsApp OTP** | `POST /auth/otp/send`, `/send-otp`, `/otp/verify`, `/verify-otp`, `sendOtpSchema`, `verifyOtpSchema`, `otp.service.js`, `wakit.client.js`, `msg91.client.js`, `messagecentral.client.js`, `notificationService.sendOtpSms` | `LoginPage.jsx` (`tab === 'otp'`), `authApi.sendOtp`, `authApi.verifyOtp`, `useAuthStore.sendOtp`, `useAuthStore.verifyOtp` | Active in UI |
| **Password Reset (Stub/Dead)** | `backend/src/jobs/email.worker.js` (`case 'password-reset'`, imports non-existent BullMQ `Worker` pattern since Redis was removed) | None | Dead code |
| **Firebase Google Login** | `POST /auth/google` and `POST /auth/firebase-login` (`auth.routes.js`), `controller.loginWithGoogle`, `authService.loginWithGoogle`, `firebase.client.js` (`verifyFirebaseToken`) | `web/src/lib/firebase.js` (`signInWithGoogle()`), `authApi.loginWithGoogle`, `useAuthStore.loginWithGoogle` | **Backend + helper exist, NOT wired into `LoginPage.jsx` or `VendorLoginPage.jsx`!** |

**Critical Auth Bugs Found:**
1. **Unvalidated `/auth/google` route:** `auth.routes.js` has no `validate(...)` Zod middleware on `/google` or `/firebase-login`, and `verifyFirebaseToken` in `firebase.client.js` calls `verifyIdToken(idToken)` without `checkRevoked = true` or explicit `aud`/`iss` verification guards beyond SDK defaults.
2. **Broken User Schema for Google Users:** `backend/src/modules/users/user.model.js` validates `phone` only via regex when present, and `user.service.js` `deleteProfile()` sets `user.phone = "${user.phone}_deleted_${Date.now()}"` (which becomes `"undefined_deleted_..."` if Google user has no phone, and fails regex if saved with validation). Also `auth.service.js` line 217 creates Google users without phone, which works only because `phone` is `sparse: true`, **but** existing `phone`-only users (created via OTP with `name: 'Vendra User'` and **no email**) cannot be auto-linked by email when they sign in with Google, risking duplicate account creation.
3. **Role Escalation via `/auth/register`:** `registerSchema` allows `role` enum `[CUSTOMER, RESTAURANT_OWNER, DELIVERY_PARTNER]`. Anyone can POST `role: 'restaurant_owner'` and bypass seller approval completely (`VendorRegisterPage.jsx` actually uses this in its "Direct Seller Account" tab!).
4. **Admin & Mobile App Coupling:** `admin/src/context/AuthContext.jsx` and `frontend/services/auth.service.ts` currently call `POST /api/v1/auth/login` (email+password). Removing `/auth/login` immediately without a migration plan will lock out `admin/` operators and mobile users.

### 1.4 Roles & Authorization Today

- **Roles (`backend/src/common/constants/roles.js`):** `customer`, `merchant_owner`, `merchant_staff`, `delivery_partner`, `super_admin`, `ops_admin`, `catalog_admin`, `support_admin`, `finance_admin`, plus legacy aliases `restaurant_owner`, `admin`.
- **RBAC (`backend/src/middlewares/rbac.middleware.js`):** `requireRole(...)` and `requirePermission(...)` expand aliases (`restaurant_owner` ≡ `merchant_owner` ≡ `merchant_staff`; `admin` ≡ `super_admin` ≡ `ops_admin`).
- **How Seller Accounts Are Created Today (Two Conflicting Paths):**
  1. *Broken Fast-Track (`VendorRegisterPage.jsx` "Direct Seller Account"):* Calls `POST /auth/register` with `role: 'restaurant_owner'`, bypassing admin verification.
  2. *Formal Onboarding (`VendorRegisterPage.jsx` "Full Merchant Onboarding"):* Calls `POST /vendors/apply` -> creates a `Vendor` document with `ownerId: req.user.id`, `approval.status: 'pending'`, `isActive: false`. Admin approves via `POST /admin/seller-applications/:id/approve` (`vendor.service.js`), which sets `vendor.approval.status = 'approved'`, `vendor.isActive = true`, and updates `User` (`role: 'merchant_owner'`, `restaurantId: vendor._id`).
- **Missing Seller Authorization Middleware:** There is **no** `requireApprovedSeller` or resource-ownership middleware anywhere in `backend/src/middlewares/`. Role checks alone do not verify whether the seller owns the `Vendor`/`Restaurant`/`Order`/`VendorListing` they are mutating.

### 1.5 Current Seller Dashboard Audit (`web` + `backend`)

| Surface / Feature | Files / Routes / Models Touched | Current State | Specific Issues Found |
| :--- | :--- | :--- | :--- |
| **Vendor Login Page** | `web/src/pages/VendorLoginPage.jsx` (`/vendor/login`) | **Broken / Outdated** | Uses email/phone + password form; must be replaced or unified with Firebase Google Sign-In + merchant status router. |
| **Vendor Onboarding** | `web/src/pages/VendorRegisterPage.jsx` (`/vendor/register`), `POST /vendors/apply`, `GET /vendors/my/application`, `Vendor` model | **Broken** | 1) Has "Direct Seller Account" bypass creating `restaurant_owner` directly.<br>2) **Payload mismatch:** frontend sends `{ phone, email, address }`, while `vendor.service.js` `applyAsSeller` reads `{ businessPhone, businessEmail, businessAddress }` -> saves `'TBD'`/`'000000'` in `Vendor.address` and `undefined` in `sellerApplication.businessPhone/Email`!<br>3) Frontend reads `res?.applicationId` which doesn't exist (`vendorsApi.apply` returns `{ vendor, message }`).<br>4) Missing store logo, description, GST/PAN/bank details, shipping/return policy, and re-apply UI if `rejected`.<br>5) Backend controller wraps errors with generic `res.status(400)` instead of `AppError`/next. |
| **Dashboard Route Guard** | `web/src/pages/VendorDashboardPage.jsx` (`/vendor/dashboard`), `App.jsx` | **Broken** | Does **not** use `useRequireAuth()` or check seller status; unauthenticated users land on an empty "Create My Storefront" screen and hit 401s. |
| **Store Loading & Multi-Model Split** | `VendorDashboardPage.jsx`, `vendorsApi.myRestaurants()` -> `GET /restaurants/owner/mine` (`Restaurant` model) vs `Vendor` model | **Broken** | Approved sellers created via `POST /vendors/apply` have a `Vendor` record (`ownerId`), **not** a `Restaurant` record (`owner`). `GET /restaurants/owner/mine` returns `[]`, trapping approved sellers on "Create My Storefront", which then creates a legacy `Restaurant` disconnected from `Vendor`! |
| **Overview Tab** | `VendorDashboardPage.jsx` (`activeTab === 'overview'`), `GET /analytics/restaurants/:restaurantId` | **Partially Broken / Incomplete** | Computes counts only from the first 50 fetched orders using wrong field `o.status`; never calls `/analytics/restaurants/:id` (and `/analytics/restaurants/:id` queries legacy `restaurant` field + non-existent `paymentStatus: 'paid'` instead of `payment.status` + `vendorId`!). No date range, no revenue chart, no top products, no low-stock alerts, no pending return/order badges. |
| **Products / Catalog Tab** | `VendorDashboardPage.jsx` (`activeTab === 'menu'`), `restaurantsApi.menu/addItem/toggleItemAvailability` (`MenuCategory`, `MenuItem`), `catalogApi` (`CatalogItem`, `VendorListing`) | **Broken / Split** | `catalogApi` and `loadStoreCatalog` exist in `VendorDashboardPage.jsx` **but are never rendered in the UI!** Only legacy `MenuItem` is wired; no product edit, no product delete, no image upload (R2), no stock quantity/tracking, no variants, no categories dropdown, no draft/active status, no search/filter, and **no ownership check** on `POST/PATCH/DELETE /catalog/listings`, `/catalog/items/vendor`, or `/restaurants/:id/menu/*` (IDOR!). |
| **Orders Tab** | `VendorDashboardPage.jsx` (`activeTab === 'orders'`), `GET /orders/restaurant/:restaurantId`, `PATCH /orders/:id/status` | **Broken + IDOR** | 1) **IDOR:** `getRestaurantOrders` and `updateOrderStatus` do not verify the seller owns the store/order!<br>2) **Field mismatch:** UI reads `order.status`, `order.totalAmount`, `order.paymentMethod`, whereas V2 orders use `orderStatus`, `pricing.totalPaise`, `payment.method`!<br>3) Missing search/filter, pagination, order detail modal/drawer, tracking/shipping carrier fields, customer contact/notes, and return/refund visibility. |
| **Returns & Refunds** | `Refund` model (`payments/refund.model.js`), `Order.refund` subdoc (`order.model.js`), `admin.service.js` `processRefundAdmin` | **Missing for Sellers** | Admin-only refund recording exists; no customer return request flow and **no seller return/refund view or accept/reject API/UI**. |
| **Earnings & Payouts** | `LedgerEntry` (`ledgerEntry.model.js`), `Settlement` (`settlement.model.js`), `ledger.service.js` | **Missing for Sellers** | Ledger models exist in backend (`recordOrderDelivered` isn't even called when `order.service.js` marks an order `DELIVERED`!), and there are **zero** seller APIs or UI tabs for per-order earnings, commission breakdown, pending vs settled balance, or payout history. |
| **Reviews & Ratings** | `Review` model (`review.model.js`), `GET /reviews/restaurant/:restaurantId`, `review.service.js` | **Missing for Sellers** | Sellers cannot view product/store reviews in dashboard or post a reply (`Review` model has no `reply` or `listingId` fields). |
| **Store Settings** | `VendorDashboardPage.jsx` (`activeTab === 'settings'`), `PATCH /vendors/:id` (admin-only), `PATCH /restaurants/:id` | **Broken / Read-Only** | `settings` tab is read-only text! Sellers cannot edit store profile, logo/banner, timings, shipping/return policy, or bank/KYC details (`PATCH /vendors/:id` requires `PERMISSIONS.VENDOR_MANAGE`, which `merchant_owner` does **not** have!). |
| **Notifications** | `Notification` model (`notification.model.js`), `GET /notifications`, `PATCH /notifications/:id/read` | **Missing in Web** | Backend notifications API works (though `notification.model.js` `type` enum omits `'seller_approved'`/`'seller_rejected'` used in `vendor.service.js`!), and `web/` has **zero** notification bell/drawer or API client. |

### 1.6 Existing E-Commerce Data Model & Seller Gaps

- **`User` (`user.model.js`):** Has `name`, `phone`, `email`, `role`, `passwordHash`, `refreshTokenHash`, `googleId`, `authProvider`, `isVerified`, `isActive`, `avatar`, `addresses[]`, `restaurantId`. Gap: `restaurantId` points to either `Restaurant` or `Vendor` ambiguously; needs clarity/unification (`vendorId` or synced `Vendor.ownerId`), and `authProvider` / `passwordHash` cleanup post-migration.
- **`Vendor` (`vendor.model.js`):** Primary V2 store model (`name`, `slug`, `type`, `vertical`, `ownership`, `ownerId`, `staff[]`, `location`, `address`, `images { logo, banner }`, `hours[]`, `isOpen`, `isActive`, `approval { status, kybDocs, reviewedBy, reviewedAt, adminNote }`, `sellerApplication { ... }`, `commission { percent, flatPaise }`, `ratingAverage`, `ratingCount`).
  - **Gaps:** `approval.status` enum lacks `'suspended'` (`['pending', 'approved', 'rejected']`); lacks `description`, `contact { phone, email }`, `kyc { panNumber, gstNumber, bankAccountName, bankAccountNumberMasked, bankIfsc, upiId }` (or `payoutDetails`), and `policies { shippingPolicy, returnWindowDays, acceptsReturns, returnPolicy }`.
- **`CatalogItem` (`catalogItem.model.js`) & `VendorListing` (`vendorListing.model.js`):** V2 product master + seller SKU offer (`pricePaise`, `mrpPaise`, `variants[]`, `addonGroups[]`, `stock { track, available, reserved, reorderLevel }`, `isAvailable`, `maxQtyPerOrder`).
  - **Gaps:** `VendorListing` lacks `isMadeToOrder` / `leadTimeDays` (if needed) and `status` (`active` vs `draft` vs `archived`, currently split across `CatalogItem.status` and `VendorListing.isAvailable`). `catalogService.search()` does not support `includeUnavailable` / seller-draft filtering, and `catalogService.createVendorItem` / `updateListing` lack seller ownership checks.
- **`Order` (`order.model.js`):** Hybrid schema supporting both V2 (`checkoutId`, `customerId`, `vendorId`, `items[].listingId`, `pricing { itemsPaise, packagingPaise, deliveryPaise, taxPaise, discountPaise, totalPaise, vendorPayablePaise, commissionPaise }`, `orderStatus`, `payment { method, status, transactionId, refundedPaise }`, `refund { ... }`) and legacy (`user`, `restaurant`, `totalAmount`, `status`).
  - **Gaps:** Missing `shipping / tracking` subdocument (`carrier`, `trackingNumber`, `trackingUrl`, `awb`, `shippedAt`, `deliveredAt`), `sellerNotes` / `orderNotes`, `returnRequest` subdocument (for customer-initiated return + seller accept/reject workflow before refund). Also `pricing.commissionPaise` & `pricing.vendorPayablePaise` are not populated on `checkoutService.createSession` or `orderService.placeOrder`!
- **`LedgerEntry` & `Settlement` (`ledgerEntry.model.js`, `settlement.model.js`):** Double-entry ledger and payout batch schemas exist, **but** `ledgerService.recordOrderDelivered(order)` is never invoked on delivery, and `Settlement` has no `payoutMethod` / `bankSnapshot` / `notes` or seller read endpoints.
- **`Review` (`review.model.js`):** Currently tied only to `restaurant` + `order` (`unique` on `order`). Lacks `vendorId`, `listingId` / `itemId` (for product-level reviews), and `sellerReply { text, repliedAt, repliedBy }`.

---

## 2. Assumptions and Open Questions

### 2.1 Assumptions

1. **Firebase Auth is the Single Google Login Mechanism:** Per your prompt (`use firebase for google login and web folder have website code and backend folder have server code`), `web/` will use Firebase JS SDK (`firebase/auth` `signInWithPopup` + `GoogleAuthProvider`) and `backend/` will verify Firebase ID tokens via `firebase-admin` (`app.auth().verifyIdToken(idToken, true)`), rather than switching to standalone Google Identity Services (`google-auth-library`).
2. **Primary Scope is `web/` + `backend/`:** Code deletions/UI rewrites target `web/` and `backend/`. Cross-client effects on `admin/` and `frontend/` are flagged below so nobody is locked out during rollout.
3. **E-Commerce Store Model:** `web/` operates as a multi-category commerce marketplace ("Vendra"), so the V2 `Vendor` + `CatalogItem` + `VendorListing` + `CheckoutSession`/`Order` pipeline is the canonical seller model. Existing legacy `Restaurant`/`MenuItem` endpoints will be bridged/protected during transition rather than breaking existing stores.
4. **Currency & Pricing:** All prices and payouts remain stored as integer **paise** (`pricePaise`, `totalPaise`, `netPayablePaise`) and rendered via `formatINRFromPaise`.
5. **Media Uploads:** Store logos, banners, product images, and seller KYC docs will upload to the existing **Cloudflare R2** integration (`backend/src/integrations/r2.client.js`), replacing raw URL-only inputs where appropriate (while still allowing valid URLs).
6. **Admin Approval Required for Sellers:** New Google users always start as `customer`. Becoming a seller requires submitting onboarding (`POST /vendors/apply`) and receiving admin approval (`approval.status === 'approved'`) before accessing seller write/order/payout tools.

### 2.2 Approved Decisions (2026-12-03)

1. **Admin Authentication:** Switch `admin/` to Firebase Google Sign-In now. Backend role checks must allow only pre-approved admin roles; a Google login must never grant an admin role.
2. **Mobile App:** Android app code is out of scope. Do not edit `frontend/` or its Firebase/OAuth files.
3. **Existing Stores:** Treat `Vendor` records as the current seller source of truth; do not migrate `Restaurant` records as part of this work.
4. **Shipping:** Sellers enter carrier/tracking details and manage shipped/delivered status.
5. **Returns:** Sellers may approve or reject return requests.
4. **Shipping & Returns Rules:** Should sellers enter manual courier tracking (`carrier`, `trackingNumber`, `trackingUrl`) and mark `PACKED` -> `SHIPPED` -> `DELIVERED` themselves, alongside existing rider dispatch? And for returns, can a seller **reject** a return request directly, or does rejection escalate to Admin?
5. **Bank/KYC Storage:** Should full bank account numbers be stored encrypted/masked (`****1234` + Razorpay Route / payout beneficiary ID) or plain masked text for manual NEFT/IMPS admin settlements?

---

## 3. Auth Changes (Firebase Google-Only Authentication)

### 3.1 Target Auth Flow

```text
[User clicks "Continue with Google" in web]
        │
        ▼
[Firebase Web SDK: signInWithPopup(auth, GoogleAuthProvider)]
        │  (returns Firebase ID Token JWT)
        ▼
[POST /api/v1/auth/google  { idToken }]   (rate-limited + Zod validated)
        │
        ▼
[Backend: firebase.client.verifyFirebaseToken(idToken, checkRevoked=true)]
   ├─ Verify signature via Google/Firebase certs, exp, iat, aud === FIREBASE_PROJECT_ID,
   │  iss === https://securetoken.google.com/<FIREBASE_PROJECT_ID>
   ├─ Require decoded.firebase.sign_in_provider === 'google.com'
   └─ Require decoded.email_verified === true && non-empty decoded.email
        │
        ▼
[User Lookup & Safe Linking in MongoDB]
   1. Find by googleId OR firebaseUid OR lowercase verified email
   2. If found:
      - Check user.isActive === true (else 403 ACCOUNT_INACTIVE)
      - Never alter user.role (admin/seller roles stay intact; no role field accepted from client)
      - Backfill googleId / firebaseUid / avatar / isVerified=true / authProvider='google'
   3. If not found:
      - Create new User { name, email, avatar, googleId, firebaseUid, role: 'customer',
        authProvider: 'google', isVerified: true, isActive: true }
        │
        ▼
[Issue Backend Session Pair]
   - Access JWT (15m, { id, role }) returned in JSON body (held in memory / auth store)
   - Refresh JWT (30d, { id, jti }) hashed into User.refreshTokenHash & set in HttpOnly Cookie
     (and optionally returned only if needed for cross-origin fallback until cookie migration completes)
```

### 3.2 API Contract (`backend/src/modules/auth/`)

#### `POST /api/v1/auth/google` (Rate limit: `authLimiter` — tighten to 20 req / 15 min per IP)
- **Request Body:**
  ```json
  { "idToken": "<firebase-id-token-jwt>" }
  ```
- **Success (`200 OK` returning / `201 Created` new user, or `200 OK` consistent envelope):**
  ```json
  {
    "success": true,
    "message": "Google login successful",
    "data": {
      "accessToken": "<jwt>",
      "refreshToken": "<jwt-optional-if-cookie-only>",
      "isNewUser": false,
      "user": {
        "_id": "...",
        "name": "...",
        "email": "...",
        "phone": "...",
        "avatar": "...",
        "role": "customer",
        "isVerified": true,
        "addresses": []
      }
    }
  }
  ```
- **Error Responses:**
  - `400 VALIDATION_ERROR`: missing/malformed `idToken`.
  - `401 TOKEN_INVALID`: invalid/expired/revoked Firebase token, wrong `aud`/`iss`, non-Google provider, or `email_verified !== true`.
  - `403 ACCOUNT_INACTIVE`: account disabled/blocked by admin.

#### `POST /api/v1/auth/refresh`
- Accepts refresh token from `req.cookies.refreshToken` (primary) or validated `req.body.refreshToken` (optional fallback if cross-domain cookies disabled in dev).
- Checks `user.isActive` (blocks disabled users from refreshing!).
- Rotates `refreshTokenHash` and issues new `accessToken` + `refreshToken` cookie.

#### `POST /api/v1/auth/logout`
- Middleware: `optionalAuthenticate`.
- Revokes `User.refreshTokenHash = null` using `req.user.id` OR decoded refresh cookie/body `id` (so even expired access tokens still revoke the server session).
- Clears `refreshToken` cookie (`path: '/api/v1/auth'`, matching cookie set path).
- Frontend also calls `firebaseSignOut(getAuth())` before clearing local state so Google/Firebase client session does not linger silently.

#### `GET /api/v1/users/me`
- Returns full current user profile (`_id`, `name`, `email`, `phone`, `avatar`, `role`, `isVerified`, `addresses`, `restaurantId`).

### 3.3 Files to Add, Change, and Delete (Auth)

| Action | File Path | Details |
| :--- | :--- | :--- |
| **Change** | `backend/src/integrations/firebase.client.js` | Pass `checkRevoked = true` to `app.auth().verifyIdToken(idToken, true)`; explicitly assert `decoded.aud === env.firebase.projectId` and `decoded.iss === \`https://securetoken.google.com/${env.firebase.projectId}\``; redact sensitive details in error logs. |
| **Change** | `backend/src/modules/auth/auth.validation.js` | Replace `registerSchema`, `loginSchema`, `sendOtpSchema`, `verifyOtpSchema` with `googleAuthSchema` (`{ idToken: z.string().min(20).max(4096) }`) and `refreshTokenSchema` (`{ refreshToken: z.string().min(1).optional() }`). |
| **Change** | `backend/src/modules/auth/auth.routes.js` | Keep **only**: `POST /google` (and optional deprecated alias `/firebase-login` if needed during rollout), `POST /refresh`, `POST /logout`. Remove `/register`, `/login`, `/otp/send`, `/send-otp`, `/otp/verify`, `/verify-otp`, `/refresh-token` alias (after grace period). Apply `validate(googleAuthSchema)` & tighter `authLimiter`. |
| **Change** | `backend/src/modules/auth/auth.controller.js` | Remove `register`, `login`, `sendOtp`, `verifyOtp`. Update `REFRESH_COOKIE_OPTIONS` (`path: '/api/v1/auth'`, configurable `sameSite: env.node.isProduction ? 'none' : 'lax'` when frontend & backend are on separate domains with `secure: true`, or `'lax'` if same-site proxy). Update `logout` to revoke DB refresh token even if access token expired. |
| **Change** | `backend/src/modules/auth/auth.service.js` | Remove `register`, `loginWithPassword`, `sendOtp`, `verifyOtpAndLogin`, `bcryptjs` import, `otpService` import. Harden `loginWithGoogle` (`firebaseUid` + `googleId` + `email` lookup, `isActive` check, never elevate roles, handle duplicate email/deleted user edge cases cleanly). Also check `user.isActive` in `refreshAccessToken`. |
| **Change** | `backend/src/modules/users/user.model.js` | Add `firebaseUid: { type: String, sparse: true, index: true }`, remove `passwordHash`, simplify `authProvider` to `['google']` (keeping migration support for legacy records until cleaned), make `email` indexed & unique (sparse only while legacy phone-only records are migrated), remove broken regex errors on soft-delete. |
| **Change** | `backend/src/modules/users/user.service.js` | Prevent changing `email` arbitrarily in `updateProfile` (email is verified by Google!), fix `deleteProfile` to clear `googleId`/`firebaseUid`/`refreshTokenHash` safely without failing phone regex. |
| **Change** | `backend/src/middlewares/rateLimiter.middleware.js` | Remove `otpLimiter`; tighten `authLimiter` (e.g., `max: 25` per `15m` window per IP). |
| **Change** | `backend/src/config/env.js` & `backend/.env.example` | Remove `OTP_TTL_SECONDS`, `OTP_MAX_ATTEMPTS`, `WAKIT_*` env vars. |
| **Change** | `backend/package.json` | Remove `bcryptjs` after verifying no other module uses it (`git grep bcrypt`). |
| **Delete** | `backend/src/modules/auth/otp.service.js` | Legacy OTP generation/verification. |
| **Delete** | `backend/src/integrations/wakit.client.js`, `msg91.client.js`, `messagecentral.client.js` | Dead WhatsApp/SMS OTP integrations. |
| **Change/Clean** | `backend/src/jobs/email.worker.js`, `backend/src/modules/notifications/notification.service.js` | Remove `password-reset` case from `email.worker.js` and `sendOtpSms` from `notification.service.js`. |
| **Change** | `web/src/lib/firebase.js` | Add `signOutFirebase()` wrapper; handle popup-closed/blocked gracefully with user-friendly messages. |
| **Change** | `web/src/api/auth.js` | Remove `register`, `login`, `sendOtp`, `verifyOtp`; keep only `loginWithGoogle({ idToken })` and `logout()`. |
| **Change** | `web/src/api/client.js` | Update 401 refresh interceptor skip-list to include `/auth/google` and `/auth/logout`. |
| **Change** | `web/src/stores/auth.store.js` | Remove `login`, `register`, `sendOtp`, `verifyOtp`; keep `loginWithGoogle()` calling `signInWithGoogle()` + `authApi.loginWithGoogle({ idToken })`; update `logout()` to also call `signOutFirebase()`. |
| **Change** | `web/src/pages/LoginPage.jsx` | Replace 3-tab password/OTP/register UI with a clean single **Continue with Google** login page + clear notice for returning password/phone users whose email matches their Google account + post-login redirect. |
| **Change / Consolidate** | `web/src/pages/VendorLoginPage.jsx` & `web/src/pages/VendorRegisterPage.jsx` | Remove password login & direct registration (`role: 'restaurant_owner'`)! Unauthenticated visitors get a **Continue with Google** prompt (which signs them in as `customer` and redirects/stays on onboarding or seller dashboard based on `vendorStatus`). |
| **Change** | `web/src/utils/validators.js` | Remove `validatePassword`. |
| **Change** | `web/src/components/layout/Header.jsx`, `Footer.jsx`, `AccountPage.jsx`, `CategoriesPage.jsx`, `ShopsPage.jsx` | Update links (`/vendor/register` -> "Become a Seller" / `/seller/onboarding` or keep `/vendor/register` route; `/vendor/login` -> "Seller Portal" linking to `/vendor/dashboard` or unified Google sign-in). |

### 3.4 Edge Cases Covered

1. **First Login vs Returning Login:**
   - First login creates `User` with `role: 'customer'`, `authProvider: 'google'`, `isVerified: true`, `googleId`, `firebaseUid`, `avatar`, and returns `isNewUser: true` so web can route smoothly (e.g., redirect back to `/checkout`, `/vendor/register`, or `/`).
   - Returning login matches by `firebaseUid` -> `googleId` -> lowercase `email`, updates `avatar` if missing, and returns `isNewUser: false`.
2. **Unverified Google Email:** Rejected with `401` (`TOKEN_INVALID`: `"A verified Google email is required"`).
3. **Disabled / Blocked Account (`isActive: false`):** Rejected in `loginWithGoogle`, `refreshAccessToken`, and `authenticate` middleware (`403 ACCOUNT_INACTIVE`: `"Your account has been deactivated. Contact support."`).
4. **Users Who Previously Only Had Password or Phone OTP:**
   - *Users with matching `email`:* Automatically linked on first Google Sign-In (`googleId` + `firebaseUid` attached, `passwordHash` unset via migration). No duplicate account created; all past orders/addresses/vendor stores remain intact.
   - *Users with missing/different `email` (e.g., OTP-only users with `"name": "Vendra User"` and no email):* Before removing old login, run a temporary banner / migration flow prompting logged-in users with no email to verify/add their Google email (or support an admin-assisted link tool). Once old auth is removed, `LoginPage.jsx` displays a clear help note: *"Password and OTP login have been retired. Sign in with the Google account linked to your email, or contact support to recover a phone-only account."*
5. **Logout & Token Expiry:** Logout clears Firebase client session, revokes DB `refreshTokenHash`, clears `httpOnly` cookie and `localStorage`, and clears Zustand/cart client state. On access token expiry, Axios interceptor refreshes automatically once; if refresh fails/expired, clears tokens and redirects cleanly when protected route runs.

### 3.5 DB Changes & Migration Script Outline

1. **Schema Updates (`User`):**
   - Add `firebaseUid: { type: String, sparse: true, index: true }`.
   - Mark `passwordHash` deprecated -> drop via migration `$unset: { passwordHash: "" }`.
2. **Migration Script (`backend/scripts/migrateUsersToGoogleAuth.js`):**
   - **Dry-run mode by default (`--dry-run`)**, `--apply` to execute.
   - Step 1: Audit users without `email` or with invalid/duplicate case-insensitive `email`, outputting a CSV/JSON report (`phone`, `_id`, `role`, `orderCount`, `vendorCount`).
   - Step 2: Normalize all existing `email` values to lowercase trimmed.
   - Step 3: Flag any `admin`/`super_admin`/`merchant_owner` lacking an `email` so operators can attach their Google email **before** legacy auth endpoints are disabled.
   - Step 4 (post-cutover): `$unset` `passwordHash` on all `User` documents and update `authProvider: 'google'` for migrated accounts.

---

## 4. Seller Dashboard Plan

### 4.1 Feature Gap Table

| Feature | Current State | Target Action |
| :--- | :--- | :--- |
| **Seller Authorization Middleware** | **Missing** — RBAC checks role only; sellers can access other stores/orders/listings (IDOR) | **Add** `requireApprovedSeller` & resource ownership middleware (`verifyVendorOwnership`, `verifyOrderOwnership`, `verifyListingOwnership`). |
| **Seller Onboarding** | **Broken** — `VendorRegisterPage.jsx` allows role escalation & sends mismatched address/phone/email fields | **Fix** — Remove password/direct bypass; require Google login first; align fields with `Vendor`; add logo/description/GST/PAN/bank/policies; handle `pending`/`approved`/`rejected`/`suspended` + re-apply. |
| **Dashboard Store Resolution** | **Broken** — Queries `Restaurant` (`GET /restaurants/owner/mine`) instead of `Vendor` (`ownerId`) | **Fix** — Add `GET /vendors/my/stores` returning approved `Vendor` storefronts (with legacy `Restaurant` fallback bridge if needed). |
| **Overview** | **Broken / Minimal** — Uses wrong status/total fields; no date filter or analytics | **Fix & Expand** — Wire `GET /vendors/my/analytics?vendorId=&range=7d|30d|90d` showing revenue, orders, AOV, date range selector, top products, low-stock alerts (`available <= reorderLevel`), pending actions (new orders, return requests). |
| **Products (Catalog)** | **Broken / Split** — `MenuItem` UI only; `catalogApi` unused; no image upload, variants, stock, or edit/delete | **Replace/Upgrade** — Full V2 `CatalogItem` + `VendorListing` CRUD (`GET/POST/PATCH/DELETE /vendors/my/products`), R2 image upload endpoint, variants, category select, stock tracking, `active`/`draft` status, search/filter, `isMadeToOrder` flag (optional). Enforce `vendorId === sellerVendor._id`. |
| **Orders** | **Broken** — Wrong fields (`status`, `totalAmount`, `paymentMethod`); no tracking, notes, or detail view | **Fix & Expand** — Read V2 fields (`orderStatus`, `pricing.totalPaise`, `payment.method`), add status filters + search + pagination, order detail drawer, full status workflow (`PLACED` -> `CONFIRMED` -> `PACKED` -> `SHIPPED` -> `DELIVERED` / `CANCELLED`), tracking carrier/AWB/URL, seller order notes. |
| **Returns & Refunds** | **Missing** — Admin-only refund write; no customer request or seller action | **Add** — Customer `POST /orders/:id/return-request` + Seller returns tab (`GET /vendors/my/returns`, `PATCH /vendors/my/returns/:orderId` to `ACCEPT` or `REJECT` with note + refund status visibility). |
| **Earnings & Payouts** | **Missing** — Models (`LedgerEntry`, `Settlement`) exist, unused by sellers and not triggered on delivery | **Add** — Auto-record ledger entries on `DELIVERED` (using `vendor.commission`); add `GET /vendors/my/earnings` & `GET /vendors/my/payouts` + Earnings tab showing gross sales, commission, pending vs settled balance, per-order breakdown, settlement history. |
| **Reviews & Ratings** | **Missing for Sellers** — Read-only restaurant reviews only | **Add** — Add `vendorId`, `listingId`, `sellerReply` to `Review`; add `GET /vendors/my/reviews` & `POST /vendors/my/reviews/:reviewId/reply` + Reviews tab. |
| **Store Settings** | **Read-Only** — Cannot edit store details, timings, policies, or KYC/bank | **Add** — Add `PATCH /vendors/my/settings` (whitelist safe fields: profile, logo/banner upload via R2, `isOpen`, hours, shipping/return policy, bank/KYC edit with re-verification note if KYC changes). |
| **Notifications** | **Missing in Web** — Backend routes exist, unused in `web/` | **Add** — Hook `GET /notifications` + unread badge + Notifications panel in seller dashboard (and header), emit seller notifications on new order, low stock, return request, payout. |

### 4.2 Data Model Changes (Fields & Indexes)

1. **`Vendor` (`backend/src/modules/vendors/vendor.model.js`):**
   - Expand `approval.status` enum: `['pending', 'approved', 'rejected', 'suspended']`.
   - Add `description: { type: String, trim: true, maxlength: 1000 }`.
   - Add `contact: { phone: String, email: String }`.
   - Add `kyc: { panNumber: String, gstNumber: String, fssaiNumber: String, bankAccountName: String, bankAccountLast4: String, bankIfsc: String, bankAccountEncryptedOrRef: { type: String, select: false }, kycStatus: { type: String, enum: ['unverified', 'pending', 'verified'], default: 'unverified' } }`.
   - Add `policies: { shippingPolicy: String, acceptsReturns: { type: Boolean, default: true }, returnWindowDays: { type: Number, default: 7 }, returnPolicy: String }`.
   - Index: `vendorSchema.index({ ownerId: 1, 'approval.status': 1 })`.
2. **`CatalogItem` & `VendorListing` (`catalogItem.model.js`, `vendorListing.model.js`):**
   - On `VendorListing`: add `isMadeToOrder: { type: Boolean, default: false }`, `leadTimeDays: { type: Number, default: 0 }`, `status: { type: String, enum: ['active', 'draft', 'archived'], default: 'active', index: true }`.
   - Indexes: `vendorListingSchema.index({ vendorId: 1, status: 1, createdAt: -1 })` and `vendorListingSchema.index({ vendorId: 1, 'stock.track': 1, 'stock.available': 1 })` (for low-stock queries).
3. **`Order` (`backend/src/modules/orders/order.model.js`):**
   - Add `shipping: { carrier: String, trackingNumber: String, trackingUrl: String, shippedAt: Date, deliveredAt: Date }`.
   - Add `sellerNotes: { type: String, maxlength: 500 }`.
   - Add `returnRequest: { status: { type: String, enum: ['NONE', 'REQUESTED', 'APPROVED', 'REJECTED', 'COMPLETED'], default: 'NONE', index: true }, reason: String, notes: String, images: [String], requestedAt: Date, reviewedAt: Date, reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' }, rejectionReason: String }`.
   - Add `PACKED` and `SHIPPED` to `ORDER_STATUS` (`backend/src/common/constants/orderStatuses.js`) and `VALID_TRANSITIONS` (`order.stateMachine.js`) alongside existing statuses so e-commerce fulfillment flows (`PLACED` -> `CONFIRMED` -> `PACKED` -> `SHIPPED` -> `DELIVERED`) work cleanly without breaking existing orders.
   - Index: `orderSchema.index({ vendorId: 1, 'returnRequest.status': 1, createdAt: -1 })`.
4. **`Review` (`backend/src/modules/reviews/review.model.js`):**
   - Add `vendorId: { type: Schema.Types.ObjectId, ref: 'Vendor', index: true }`, `listingId: { type: Schema.Types.ObjectId, ref: 'VendorListing', index: true }`.
   - Add `sellerReply: { text: { type: String, maxlength: 500 }, repliedAt: Date, repliedBy: { type: Schema.Types.ObjectId, ref: 'User' } }`.
   - Indexes: `reviewSchema.index({ vendorId: 1, createdAt: -1 })`, `reviewSchema.index({ listingId: 1, createdAt: -1 })`.
5. **`Notification` (`backend/src/modules/notifications/notification.model.js`):**
   - Expand `type` enum to include `'seller_approved'`, `'seller_rejected'`, `'new_order'`, `'low_stock'`, `'return_request'`, `'payout'`.
6. **`LedgerEntry` & `Settlement` (`ledgerEntry.model.js`, `settlement.model.js`):**
   - Ensure `Settlement` stores `payoutReference`, `notes`, `bankSnapshot: { accountLast4, ifsc }` and index `{ vendorId: 1, status: 1, createdAt: -1 }`.

### 4.3 Seller & Onboarding API List

All `/vendors/my/*` routes (except `/apply` and `/my/application`) require `authenticate` + `requireApprovedSeller` (which resolves `req.vendor` from `Vendor.findOne({ ownerId: req.user.id, 'approval.status': 'approved', isActive: true })` and rejects suspended/unapproved accounts with `403`). Every single-item route checks `resource.vendorId.equals(req.vendor._id)` (IDOR protection).

| Method & Path | Auth / Middleware | Validation (Zod) | Purpose |
| :--- | :--- | :--- | :--- |
| `POST /api/v1/vendors/apply` | `authenticate` (customer) | `applySellerSchema`: businessName, businessType, ownerName, contactPhone, contactEmail, address, description, gstNumber?, panNumber?, bankDetails? | Submit/re-submit seller onboarding application (replaces broken payload mismatch & prevents direct role upgrade). |
| `GET /api/v1/vendors/my/application` | `authenticate` | Query none | Return latest application status (`none` / `pending` / `approved` / `rejected` / `suspended`) + `adminNote`. |
| `GET /api/v1/vendors/my/stores` | `authenticate`, `requireApprovedSeller` | — | Return approved `Vendor` storefronts owned by user (`ownerId: req.user.id`). |
| `GET /api/v1/vendors/my/analytics` | `authenticate`, `requireApprovedSeller` | `range` (`7d`/`30d`/`90d` or `from`/`to`), `vendorId?` | Sales, order counts, revenue time-series, top 5 products, low-stock count & items, pending orders/returns count. |
| `GET /api/v1/vendors/my/products` | `authenticate`, `requireApprovedSeller` | `q`, `categoryId`, `status` (`active`/`draft`/`archived`), `stockState` (`low`/`out`), `page`, `limit` | Paginated seller-owned `VendorListing` + populated `CatalogItem` (scoped strictly to `req.vendor._id`). |
| `POST /api/v1/vendors/my/products` | `authenticate`, `requireApprovedSeller` | `createProductSchema`: name, categoryId, description, pricePaise, mrpPaise?, images[], variants[], stock { track, available, reorderLevel }, status (`active`/`draft`), isMadeToOrder?, unit?, gstPercent? | Atomically create `CatalogItem` (`scope: 'vendor'`, `vendorId: req.vendor._id`) + `VendorListing`. |
| `PATCH /api/v1/vendors/my/products/:listingId` | `authenticate`, `requireApprovedSeller` | `updateProductSchema` | Update seller product & listing (rejects `lockedFields`, validates ownership). |
| `DELETE /api/v1/vendors/my/products/:listingId` | `authenticate`, `requireApprovedSeller` | Params `listingId` | Soft-archive listing + catalog item (`status: 'archived'`, `isAvailable: false`). |
| `POST /api/v1/vendors/my/upload` | `authenticate`, `requireApprovedSeller` | Multer image/pdf check (`<= 5MB`, MIME whitelist) | Upload product photo, store logo/banner, or KYC doc to Cloudflare R2 and return public URL. |
| `GET /api/v1/vendors/my/orders` | `authenticate`, `requireApprovedSeller` | `status`, `paymentMethod`, `q`, `from`, `to`, `page`, `limit` | Paginated orders for `req.vendor._id` (supports both V2 `vendorId` and bridged legacy `restaurant`). |
| `GET /api/v1/vendors/my/orders/:orderId` | `authenticate`, `requireApprovedSeller` | Params `orderId` | Full order detail, timeline, customer shipping info, tracking, notes, return info. |
| `PATCH /api/v1/vendors/my/orders/:orderId/status` | `authenticate`, `requireApprovedSeller` | `sellerOrderStatusSchema`: `status` (`CONFIRMED`/`ACCEPTED`/`PACKED`/`PREPARING`/`SHIPPED`/`OUT_FOR_DELIVERY`/`DELIVERED`/`CANCELLED`), `reason?`, `shipping?: { carrier, trackingNumber, trackingUrl }`, `sellerNotes?` | Transition order via state machine with strict `order.vendorId === req.vendor._id` check; triggers ledger recording on `DELIVERED` & stock release on `CANCELLED`. |
| `PATCH /api/v1/vendors/my/orders/:orderId/notes` | `authenticate`, `requireApprovedSeller` | `{ sellerNotes }` | Save internal order notes. |
| `POST /api/v1/orders/:id/return-request` | `authenticate` (customer owner) | `{ reason, notes?, images? }` | Customer requests return on `DELIVERED` order within `vendor.policies.returnWindowDays`. |
| `GET /api/v1/vendors/my/returns` | `authenticate`, `requireApprovedSeller` | `status` (`REQUESTED`/`APPROVED`/`REJECTED`/`COMPLETED`), `page`, `limit` | List return requests on seller's orders. |
| `PATCH /api/v1/vendors/my/returns/:orderId` | `authenticate`, `requireApprovedSeller` | `{ action: 'APPROVE' | 'REJECT', reason?, notes? }` | Approve or reject return request; approved return creates `Refund` (`PENDING` for Razorpay/Admin settlement or triggers refund flow) & notifies customer. |
| `GET /api/v1/vendors/my/earnings` | `authenticate`, `requireApprovedSeller` | `from`, `to`, `page`, `limit` | Summary (`grossSalesPaise`, `commissionPaise`, `refundsPaise`, `netPayablePaise`, `pendingSettlementPaise`, `settledPaise`) + per-order ledger list. |
| `GET /api/v1/vendors/my/payouts` | `authenticate`, `requireApprovedSeller` | `page`, `limit` | Paginated `Settlement` payout history for `req.vendor._id`. |
| `GET /api/v1/vendors/my/reviews` | `authenticate`, `requireApprovedSeller` | `rating`, `replied`, `page`, `limit` | Seller's product/store reviews. |
| `POST /api/v1/vendors/my/reviews/:reviewId/reply` | `authenticate`, `requireApprovedSeller` | `{ text }` (min 2, max 500) | Post or update seller's reply on a review belonging to their store/product. |
| `PATCH /api/v1/vendors/my/settings` | `authenticate`, `requireApprovedSeller` | `updateVendorSettingsSchema` | Update store description, logo/banner, contact, `isOpen`, hours, shipping/return policy, bank/KYC details (never allows changing `approval.status` or `commission`). |
| *Hardening Existing Routes* | `restaurants.routes.js`, `menu.routes.js`, `catalog.routes.js`, `orders.routes.js`, `analytics.routes.js` | Ownership middleware | Add owner checks (`restaurant.owner === req.user.id` or `vendor._id === req.vendor._id` or admin) on all existing merchant endpoints to close IDOR gaps. |

### 4.4 Frontend Pages & Components (`web/src/`)

- **Design Direction:** Reuse existing Vendra light canvas (`#fcfbfa`, `#ffffff` surfaces, `#120b0d` ink, `#990024` Royal Crimson accent, `Plus Jakarta Sans`), clean subtle spacing (`shadow-xs`, `bg-[#f7f6f3]` secondary fills) without heavy borders, responsive mobile drawer/tabs.
- **Pages to Refactor / Add:**
  1. `web/src/pages/LoginPage.jsx` — Clean single Google Sign-In screen (`Continue with Google` button + Firebase error handling + account transition notice).
  2. `web/src/pages/VendorRegisterPage.jsx` — Multi-step or cleanly grouped **Seller Onboarding** page (requires Google login first; pre-fills name/email; collects store name, logo upload, vertical/type, description, contact, address, GST/PAN/bank details; displays `pending` / `rejected` status banner with re-apply capability).
  3. `web/src/pages/VendorLoginPage.jsx` — Simplified redirect/gateway: if signed in & approved -> redirect `/vendor/dashboard`; if signed out -> Google Sign-In button; if customer -> CTA to `/vendor/register`.
  4. `web/src/pages/VendorDashboardPage.jsx` — Protected with `useRequireAuth()` + approved seller check; responsive sidebar/top-pill shell with 8 focused views:
     - `SellerOverviewTab.jsx` (date range filter `7d`/`30d`/`90d`, KPI cards, revenue/orders bar/trend view, top products, low-stock alerts, pending actions).
     - `SellerProductsTab.jsx` + `ProductEditorModal.jsx` (search, status/stock filter, add/edit/delete/archive, R2 multi-image upload, variants editor, category selector, `active`/`draft` toggle, `isMadeToOrder` option).
     - `SellerOrdersTab.jsx` + `OrderDetailDrawer.jsx` (status filter pills, search, status transition buttons, shipping/tracking input modal, seller notes, return badge).
     - `SellerReturnsTab.jsx` (return requests list, customer reason/photos, accept/reject modal, refund status).
     - `SellerEarningsTab.jsx` (available/pending/settled KPIs, per-order earnings & commission table, payout settlements history).
     - `SellerReviewsTab.jsx` (ratings breakdown, review list, inline reply form).
     - `SellerSettingsTab.jsx` (store profile + R2 logo/banner upload, open/closed toggle, shipping & return policy, KYC/bank details).
     - `SellerNotificationsBell.jsx` (notifications dropdown/tab with mark-read).
  5. `web/src/api/vendors.js` — Add typed-style API methods for all `/vendors/my/*` endpoints + `web/src/api/notifications.js` for notifications.

---

## 5. Security Checklist

- [ ] **Firebase Token Verification:** Verify ID token with `verifyIdToken(idToken, true)` (`checkRevoked = true`), explicitly verify `aud === FIREBASE_PROJECT_ID`, `iss === https://securetoken.google.com/<FIREBASE_PROJECT_ID>`, `firebase.sign_in_provider === 'google.com'`, and `email_verified === true`. Never trust `email`, `uid`, or `name` sent directly in body.
- [ ] **Role Escalation Prevention:** Ignore any `role` field on auth/onboarding requests; new Google users are always `customer`. Admin roles can **only** be assigned via DB/super-admin tooling, never via login or onboarding. Remove `/auth/register` completely.
- [ ] **IDOR Prevention (Seller Isolation):** Middleware enforces `req.vendor = Vendor.findOne({ ownerId: req.user.id, 'approval.status': 'approved', isActive: true })`. All product, order, return, review, earnings, and settings queries scope strictly by `vendorId: req.vendor._id`. Harden legacy `order.service.js`, `menu.routes.js`, `catalog.routes.js`, and `analytics.routes.js` with ownership checks too.
- [ ] **Mass-Assignment Protection:** Explicit field whitelists via Zod schemas on every `POST`/`PATCH` endpoint (`approval.status`, `commission`, `lockedFields`, `isVerified`, `role` strictly forbidden from seller input).
- [ ] **Cookies & CSRF:** Set `httpOnly: true`, `secure: env.node.isProduction`, `sameSite` appropriately (`'lax'` when behind same-origin proxy, or `'none'` + `secure: true` with strict CORS allowlist + custom header check if cross-origin), `path: '/api/v1/auth'`. Remove wildcard `*.vercel.app` origin acceptance in `backend/src/app.js` in favor of explicit `ALLOWED_ORIGINS`.
- [ ] **Rate Limiting:** `authLimiter` on `/auth/google` and `/auth/refresh` (e.g. 25 req / 15 min per IP); `uploadLimiter` on `/vendors/my/upload`; `globalLimiter` remains active.
- [ ] **Sensitive Data & Logging:** Never log `idToken`, `accessToken`, `refreshToken`, `passwordHash`, or full bank account numbers; mask bank account numbers (`****1234`) in API responses and logs.
- [ ] **Upload Safety:** Validate Multer file MIME (`image/jpeg`, `image/png`, `image/webp`, `application/pdf` for KYC), file size (`<= 5MB`), and store under vendor-scoped R2 prefixes (`ftafat/vendors/<vendorId>/...`).

---

## 6. Phased Task Breakdown

| Phase & Task | Description | Files Touched | Est. Effort |
| :--- | :--- | :--- | :--- |
| **Phase 0: Audit & User Migration Prep** | Build dry-run/apply script to audit users missing `email`, normalize emails, and verify all active admins/sellers have valid Google emails. | `backend/scripts/migrateUsersToGoogleAuth.js` | 0.5 day |
| **Phase 1: Firebase Google Auth (Additive + Hardened)** | Harden `verifyFirebaseToken` (`checkRevoked`, `aud`/`iss`); add Zod validation + tighter rate limit on `/auth/google`; update `User` schema (`firebaseUid`); wire `LoginPage.jsx` & `VendorLoginPage.jsx` with `signInWithGoogle` alongside existing tabs so users can transition safely. | `backend/src/integrations/firebase.client.js`, `auth.validation.js`, `auth.routes.js`, `auth.service.js`, `auth.controller.js`, `user.model.js`, `web/src/lib/firebase.js`, `web/src/pages/LoginPage.jsx`, `web/src/stores/auth.store.js` | 1 day |
| **Phase 2: Legacy Auth Removal & User Cutover** | Run user migration (`$unset` `passwordHash`); switch `LoginPage`, `VendorLoginPage`, `VendorRegisterPage` to Google-only; delete `register`/`login`/`otp` routes, `otp.service.js`, SMS clients, `bcryptjs`, `validatePassword`; harden `logout` + `app.js` CORS + `isActive` check on refresh. | `backend/src/modules/auth/*`, `backend/src/integrations/wakit|msg91|messagecentral.client.js`, `backend/src/app.js`, `backend/src/config/env.js`, `web/src/pages/LoginPage.jsx`, `VendorLoginPage.jsx`, `VendorRegisterPage.jsx`, `web/src/api/auth.js`, `client.js`, `validators.js` | 1 day |
| **Phase 3: Seller Auth Middleware & Onboarding Fix** | Create `requireApprovedSeller` & ownership helpers; expand `Vendor` schema (`suspended`, `kyc`, `policies`, `description`, `contact`); fix `/vendors/apply` payload mismatch & error handling; overhaul `VendorRegisterPage.jsx` + `VendorDashboardPage.jsx` guard & `GET /vendors/my/stores` resolution; bridge legacy `Restaurant` owners if needed. | `backend/src/middlewares/seller.middleware.js`, `backend/src/modules/vendors/*`, `web/src/pages/VendorRegisterPage.jsx`, `web/src/pages/VendorDashboardPage.jsx`, `web/src/api/vendors.js` | 1.5 days |
| **Phase 4: Seller Overview, Products (R2 Upload), & Orders** | Add `PACKED`/`SHIPPED` order states + `shipping`/`sellerNotes`; implement `/vendors/my/analytics`, `/products`, `/upload`, `/orders`; close IDOR gaps on legacy `/orders/restaurant/:id`, `/restaurants/:id/menu`, `/catalog/*`, `/analytics/*`; build Overview, Products, and Orders tabs in `web/`. | `backend/src/common/constants/orderStatuses.js`, `order.stateMachine.js`, `order.model.js`, `order.service.js`, `catalogItem.model.js`, `vendorListing.model.js`, `vendor.routes.js`, `vendor.controller.js`, `vendor.service.js`, `web/src/components/vendor/*` | 2.5 days |
| **Phase 5: Returns, Earnings/Payouts, Reviews, Settings & Notifications** | Wire `ledgerService.recordOrderDelivered` on delivery + vendor `commission` calc; add customer return request + seller return accept/reject; add `GET /vendors/my/earnings` & `/payouts`; add `Review` `sellerReply` + endpoints; add `PATCH /vendors/my/settings`; add web `notifications` API + bell; build remaining dashboard tabs. | `order.model.js`, `order.service.js`, `ledger.service.js`, `settlement.model.js`, `review.model.js`, `review.service.js`, `notification.model.js`, `vendor.routes/controller/service.js`, `web/src/api/notifications.js`, `web/src/components/vendor/*` | 2.5 days |
| **Phase 6: Security Hardening, Tests & Verification** | Write Jest + Supertest unit/integration tests for Firebase auth, email linking, role escalation, seller isolation (IDOR), order/return flows; run `npm --prefix backend test` and `npm --prefix web run build` + `lint`. | `backend/tests/unit/*`, `backend/tests/integration/*` | 1.5 days |

---

## 7. Testing Plan

### 7.1 Unit Tests (`backend/tests/unit/`)
- **Firebase Google Auth (`auth.service.test.js`):**
  - Creates new `customer` user on first valid Google login (`email_verified: true`, `provider: 'google.com'`).
  - Links existing password/OTP user by lowercase verified email without creating duplicates and preserves existing `role` (e.g., `merchant_owner` stays `merchant_owner`).
  - Rejects `email_verified: false` (`401`), non-Google provider (`401`), expired/revoked token (`401`), and `isActive: false` user (`403`).
  - Ignores/strips any `role: 'admin'` injected in request payload.
- **Seller Middleware & Ownership (`seller.middleware.test.js`):**
  - Blocks `customer`, `pending` vendor, `rejected` vendor, `suspended` vendor (`403`).
  - Allows `approved` vendor and attaches `req.vendor`.
- **Order State Machine & Ledger (`order.stateMachine.test.js`, `ledger.service.test.js`):**
  - Validates `PLACED` -> `CONFIRMED` -> `PACKED` -> `SHIPPED` -> `DELIVERED` transitions, rejects illegal jumps, calculates `commissionPaise` + `vendorPayablePaise` accurately on delivery.

### 7.2 Integration Tests (`backend/tests/integration/` with Supertest + mocked `firebase.client`)
- **Removed Legacy Endpoints:** `POST /api/v1/auth/login`, `/register`, `/otp/send`, `/otp/verify` all return `404`.
- **Auth Lifecycle:** `POST /api/v1/auth/google` -> `GET /api/v1/users/me` -> `POST /api/v1/auth/refresh` (rotation + reuse detection) -> `POST /api/v1/auth/logout` (subsequent refresh fails).
- **Role Escalation Attempts:**
  - `POST /api/v1/auth/google` with `{ idToken, role: 'admin' }` -> user created as `customer`.
  - `PATCH /api/v1/users/me` with `{ role: 'super_admin' }` -> role unchanged.
  - `PATCH /api/v1/vendors/my/settings` with `{ approval: { status: 'approved' }, commission: { percent: 0 } }` -> ignored/rejected.
- **Cross-Seller Isolation (IDOR):**
  - Seller A tries `PATCH /api/v1/vendors/my/products/:sellerBListingId`, `PATCH /api/v1/vendors/my/orders/:sellerBOrderId/status`, `POST /api/v1/vendors/my/reviews/:sellerBReviewId/reply`, `GET /api/v1/orders/restaurant/:sellerBId` -> all return `403` or `404`.
- **Onboarding & Returns:** Customer applies -> Admin approves -> Seller creates product -> Customer orders & delivers -> Customer requests return -> Seller approves/rejects -> Earnings & Refund state verified.

### 7.3 Manual QA Checklist (`web/`)
1. **Fresh Google Sign-In:** Sign in with new Gmail -> lands as `customer`, header avatar/initial shown, `localStorage`/cookie active, refresh page stays logged in.
2. **Existing User Linking:** Log in with Gmail matching an existing DB customer/seller account -> past orders, addresses, and seller store still intact.
3. **Old Password/Phone User UX:** Login screen shows only Google button + clear transition note; no password/OTP/register forms or dead links remain in Header, Footer, Login, Account, or Vendor pages.
4. **Onboarding States:** Submit seller form (with R2 logo) -> dashboard shows "Pending Review" -> Admin approves in `admin/` -> refresh shows full Seller Dashboard -> test "Rejected" re-application flow.
5. **Seller Daily Workflow (Desktop + Mobile ~375px):** Check Overview date filter + low-stock alert -> create/edit product with variants & R2 image -> filter orders, update `PLACED` -> `CONFIRMED` -> `PACKED` -> `SHIPPED` + tracking number -> review Earnings & Payouts -> reply to a review -> edit store settings & toggle Open/Closed -> check Notification bell -> Sign Out cleanly.

---

## 8. Rollout and Rollback Plan

### 8.1 Rollout Order (Zero Lockout)
1. **Stage 1 — Pre-Migration Audit:** Run `migrateUsersToGoogleAuth.js --dry-run`. Contact/update any `admin` or `merchant_owner` accounts missing an `email` so every privileged user has a verified Google email attached.
2. **Stage 2 — Ship Firebase Google Login Alongside Existing Auth:** Deploy backend `/auth/google` hardening + `web/` Google Sign-In button first while legacy `/auth/login` & `/auth/otp/*` remain temporarily active for `admin/` and `frontend/`.
3. **Stage 3 — User Linking Window & Notification:** Prompt logged-in users without email to link/confirm their Google email; let existing users sign in with Google so `googleId`/`firebaseUid` populate automatically.
4. **Stage 4 — Cut Over `web/` & Remove Legacy Auth:** Confirm `admin/` and `frontend/` auth strategy (per Open Questions 1 & 2), then deploy `web/` Google-only UI + delete `/register`, `/login`, `/otp/*` routes and run `migrateUsersToGoogleAuth.js --apply` to unset `passwordHash`.
5. **Stage 5 — Seller Dashboard Release:** Deploy seller middleware, onboarding fix, IDOR patches, and new Seller Dashboard tabs; verify existing live stores resolve under `GET /vendors/my/stores`.

### 8.2 Rollback Plan
- **Auth Rollback:** Keep a tagged release commit right before Stage 4 (`pre-google-only-cutover`) and **do not** run `$unset: { passwordHash: "" }` until 7 days after Stage 4 succeeds cleanly in production. If Firebase outage or unexpected lockout happens during Stage 4, revert the backend/web commit to restore `/auth/login` + `/auth/otp/*` immediately with intact `passwordHash` values.
- **Seller Dashboard Rollback:** All new `Vendor`, `Order`, and `Review` fields are additive and backward-compatible (`default` values). Existing legacy `/restaurants` data is not deleted; if a seller view regression occurs, rollback `web/` and `vendor.routes.js` without requiring any DB downgrade.

---

## 9. Environment Variables & Third-Party Setup

### 9.1 Firebase Console Setup
1. Open **Firebase Console** -> Project `ftafat-48f91` (or your target project).
2. **Enable Google Provider:** *Authentication -> Sign-in method -> Add new provider -> Google -> Enable*, set Support Email, Save.
3. **Authorized Domains:** *Authentication -> Settings -> Authorized domains* -> Add:
   - `localhost` (dev)
   - Production web domain(s), e.g., `vendra.in`, `www.vendra.in`, `vendra-vfef.vercel.app`, `vendra-rho.vercel.app`.
4. **Web App Config (`web/.env`):** *Project Settings -> Your apps -> Web app* -> Copy `apiKey`, `authDomain`, `projectId`, `appId`.
5. **Service Account (`backend/.env`):** *Project Settings -> Service accounts -> Generate new private key* -> Extract `project_id`, `client_email`, `private_key` (escape newlines as `\n`).

### 9.2 Required Environment Variables

**`backend/.env`:**
- **Keep / Required:** `NODE_ENV`, `PORT`, `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`, `ALLOWED_ORIGINS` (explicit comma-separated web/admin origins, no wildcards), `FIREBASE_PROJECT_ID`, `FIREBASE_PRIVATE_KEY`, `FIREBASE_CLIENT_EMAIL`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`.
- **Add (Recommended):** `COOKIE_SAMESITE=lax` (or `none` if `web` and `backend` are hosted on separate origins in prod).
- **Remove:** `OTP_TTL_SECONDS`, `OTP_MAX_ATTEMPTS`, `WAKIT_API_KEY`, `WAKIT_TEMPLATE_NAME`, `WAKIT_TEMPLATE_LANG`, `WAKIT_BASE_URL`.

**`web/.env`:**
- `VITE_API_URL` (e.g. `http://localhost:3000/api/v1` or production API URL)
- `VITE_SOCKET_URL` (e.g. `http://localhost:3000`)
- `VITE_RAZORPAY_KEY_ID`
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_APP_ID`
