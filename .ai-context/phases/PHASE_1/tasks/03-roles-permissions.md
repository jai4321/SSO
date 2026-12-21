# 1.3 Roles and Permissions (Organization Users)

Requirements: [summary.md](../summary.md) (Backend Task 4); roles are fixed: SUPERADMIN, ADMIN, MEMBER. Depends on 1.2.

## Backend
- [x] Add system-wide `permissions` and `role_permissions` tables and seed the fixed role grant matrix
- [x] Load current database grants for authenticated requests and include `user.permissions` in `GET /api/auth/me`
- [x] Add `requirePermission` and use permission grants for organization user routes
- [x] Keep ADMIN creator limits, MEMBER user-management denial, and role-assignment limits in backend policy checks
- [x] Keep SUPERADMIN access outside creator scope explicit and record override events in `audit_events`
- [x] Prevent removing or demoting the last active SUPERADMIN
- [x] Keep grants system-managed; runtime grant editing is outside this task
- [x] Keep built-in permission keys in the shared contracts package so API and frontend use one definition
- [x] Cache the authenticated-user context (`id`, `organizationId`, `organizationRole`, and `permissions`) in Redis under a namespaced user key
- [x] On cache miss, load from the database, verify user and organization eligibility, load current role permissions, then populate Redis
- [x] Set cache expiry to the access token's `exp` when populating; do not extend TTL on hits so newer tokens cannot keep stale context alive indefinitely
- [x] Invalidate affected cache entries after successful user role changes, activation/deactivation, deletion, and organization verification
- [x] Fall back to the database when Redis is unavailable; the token-bounded TTL limits stale cache data if invalidation fails
- [x] Preserve tenant scoping and reject malformed or mismatched cache entries, falling back to the database

## Frontend
- [x] Validate `/me` role and permission data and gate navigation and actions with shared `useCan`

## Tests
- [x] Verify migration grant matrix and permission guard behavior for SUPERADMIN, ADMIN, and MEMBER
- [x] Verify ADMIN creator limits, cross-organization denial, role assignment policy, and last-SUPERADMIN protection
- [x] Verify malformed/unknown frontend permission lists fail closed
- [x] Verify cache hits avoid repeated authenticated-user and permission database reads
- [x] Verify cache misses reload from the database and populate Redis
- [ ] Verify role/status/deletion/organization-status mutation paths invalidate cached context
- [x] Verify expiry, Redis-unavailable behavior, and cross-user/organization isolation

Workspace membership and product-action checks are tracked with Phase 1.4 workspace routes.
