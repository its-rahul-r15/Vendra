# Task: Google-only Login + Seller Dashboard Fix

You are working inside an existing e-commerce codebase (MERN stack assumed; confirm from the repo). Do NOT start coding. First audit the project, then produce a detailed implementation plan as `IMPLEMENTATION_PLAN.md` in the repo root. I will review the plan before any code is written.

## Ground rules

- This is a live/existing product. Do not break existing users, orders, products or sellers.
- Reuse what already exists (models, routes, components, UI kit, state management). Do not rewrite things that work.
- Follow the project's current folder structure, naming and code style.
- Any assumption you make must be listed explicitly in the plan under "Assumptions".
- If something is unclear and cannot be answered from the code, list it under "Open questions" instead of guessing.

## Step 1: Audit (do this first, output findings in the plan)

Inspect the repo and report:

1. Stack and versions (frontend, backend, DB, auth libs, session/JWT approach).
2. Current auth: every login/register/reset method that exists today (email+password, OTP, phone, other social logins), the routes, controllers, models, middleware, frontend pages and components involved.
3. How roles work today (customer / seller / admin), where role checks happen, how seller accounts are created.
4. Current seller dashboard: every page, route, API and model it touches. Mark each as working, broken or missing.
5. Existing e-commerce data model: products, variants, categories, orders, order items, payments, shipping, returns, reviews, payouts. Note gaps relevant to a seller.

## Step 2: Google-only authentication

Goal: Google Sign-In becomes the single way to log in. Everything else is removed.

Requirements:

- Frontend uses Google Identity Services to get an ID token. Backend verifies it with `google-auth-library` (check `aud`, `iss`, `exp`, `email_verified`). Never trust data sent by the client without verifying the token.
- Remove all other login methods end to end: email/password, OTP, register, forgot/reset password, other social logins. This includes routes, controllers, validators, email templates, frontend pages/forms, links in navbar/footer, and dead dependencies.
- Existing users must keep their accounts. Match an existing user by verified Google email and link `googleId` to that record. Plan a safe migration for users whose stored email differs or is missing. Do not create duplicate accounts.
- Keep the existing session mechanism (JWT/cookie) after the Google verification, unless the audit shows it is insecure; if so, recommend a fix.
- Role handling: login itself does not decide role. New Google users become customers. Becoming a seller is a separate onboarding flow (see below). Admin roles must not be grantable through the login flow.
- Handle: first login vs returning login, unverified Google email, account disabled/blocked, logout, token expiry, and users who previously only had a password (what message they see).
- Security: CSRF/cookie flags, rate limiting on the auth endpoint, no sensitive data in logs, env var handling for the Google client ID/secret, allowed origins.
- Plan must include a rollout order that avoids locking users out (for example: ship Google login, migrate users, then remove old methods).

## Step 3: Seller dashboard

Goal: a complete, working seller dashboard that fits this e-commerce's existing data and flows. Keep what already exists and works; fix what is broken; add what is missing. Use the audit to decide, and show a gap table (feature, current state, action).

Features a seller should have (adapt to what this store actually needs, drop what does not apply and say why):

- **Seller onboarding:** "Become a seller" after Google login, store name, logo, description, contact, address, GST/PAN/bank details as applicable, approval status (pending / approved / rejected / suspended) with admin approval if the platform needs it.
- **Overview:** sales, orders, revenue over a date range, top products, low-stock alerts, pending actions.
- **Products:** list with search/filter, add/edit/delete, images, price, stock, variants, categories, active/draft status, and made-to-order or similar flags if the store uses them. A seller must only ever see and edit their own products.
- **Orders:** list and detail view of orders containing the seller's items, status flow (new, confirmed, packed, shipped, delivered, cancelled), tracking/shipping details, cancellation and return handling, order notes.
- **Returns and refunds:** return requests, accept/reject, refund status.
- **Earnings and payouts:** per-order earnings, platform commission, settlement/payout history, pending vs settled amounts.
- **Reviews and ratings:** view reviews on their products, optional reply.
- **Store settings:** profile, bank/KYC edit, shipping and return policy, store open/closed.
- **Notifications:** new order, low stock, return request, payout.

Cross-cutting requirements:

- Authorization: every seller API must check that the logged-in user is an approved seller and owns the resource (no IDOR). Add this as middleware, not per-controller ad hoc checks.
- Pagination, filtering and sensible indexes for the list endpoints.
- Validation on all inputs, consistent error format, loading/empty/error states in the UI.
- UI: reuse the existing design system and components. Keep the dashboard clean and minimal, avoid heavy borders (prefer spacing, background tone and shadows lightly). It should not look like a generic admin template.
- Responsive: usable on mobile.

## Step 4: What the plan must contain

Write `IMPLEMENTATION_PLAN.md` with these sections:

1. **Audit summary** (what exists today, what is broken)
2. **Assumptions and open questions**
3. **Auth changes:** target flow diagram or step list, API contract (request/response), files to add, change and delete, DB changes and migration script outline
4. **Seller dashboard:** gap table, data model changes (fields, indexes), API list with method/path/auth/validation, frontend pages and components to add or change
5. **Security checklist**
6. **Phased task breakdown** in order, each task small and independently testable, with the files it touches and a rough effort estimate
7. **Testing plan:** unit, integration and manual test cases (including existing-user login, seller isolation, role escalation attempts)
8. **Rollout and rollback plan**
9. **Environment variables and third-party setup needed** (Google Cloud console steps, authorized origins and redirect URIs)

Keep the plan specific to this repo, with real file paths and names from the audit. Avoid generic advice.