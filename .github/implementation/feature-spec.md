# Vendra Web/Admin Modernization Feature Spec

## Scope and decisions

Implement the approved Firebase Google authentication and seller workflows in `web/`, `admin/`, and `backend/`. Android client files are excluded. Existing seller records are in `Vendor`; seller shipping uses manual carrier/tracking details; sellers make return approval decisions.

## Requirements

### REQ-001 — Verified Google authentication

Web and Admin sign in with Firebase Google authentication and exchange the Firebase ID token with `POST /api/v1/auth/google`. The backend verifies signature, revocation, project audience/issuer, Google provider, and verified email. New accounts receive the customer role; existing roles are preserved.

**Acceptance criteria**
- Login succeeds only with a valid Google Firebase ID token for the configured project.
- Invalid, revoked, wrong-project, unverified-email, or non-Google tokens are rejected.
- A new account cannot choose its role in the request.

### REQ-002 — Restricted Admin access

The Admin panel uses Google Sign-In and permits only pre-existing users whose backend role is an approved Admin role. Remove default/demo credentials from the Admin login UI.

**Acceptance criteria**
- Admin login sends the Firebase ID token to the backend.
- Non-admin Google accounts receive an access-denied result and do not retain an Admin JWT.
- Local logout clears the Admin session even if the API is unavailable.

### REQ-003 — Seller onboarding and store resolution

Seller onboarding creates/updates `Vendor` applications, never self-assigns a seller role, and exposes stores only after approval. `Vendor` is the authoritative store model.

### REQ-004 — Seller isolation and catalog

Approved sellers may manage only their own catalog listings and uploads. Every seller endpoint validates ownership and input fields.

### REQ-005 — Seller order fulfillment

Seller order views use V2 order fields and support valid status transitions, manual carrier/tracking data, and seller notes.

### REQ-006 — Seller return decisions

Customers may request eligible returns; sellers may approve or reject requests with an auditable reason and corresponding refund state.

### REQ-007 — Seller operations

Seller dashboard provides analytics, earnings/payouts, reviews/replies, store settings, and notifications, all scoped to the authenticated approved `Vendor`.

### REQ-008 — Android exclusion

No source or Firebase/OAuth configuration under `frontend/` is changed in this implementation.
