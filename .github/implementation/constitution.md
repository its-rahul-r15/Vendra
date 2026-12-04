# Implementation Constitution

1. Verify Firebase ID tokens on the backend; never trust client-supplied identity or role claims.
2. Admin and seller authorization is based on persisted backend roles, approval state, and resource ownership.
3. Never commit Firebase service-account private keys or other credentials.
4. Keep database changes additive and preserve existing records; do not run destructive migrations without explicit approval.
5. Keep currency in integer paise and follow existing project patterns for API responses, validation, logging, and tests.
6. Do not modify the Android app (`frontend/`) in this implementation.
