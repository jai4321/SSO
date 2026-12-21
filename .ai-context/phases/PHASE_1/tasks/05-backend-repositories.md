# Backend Repository Layer

## Goal
Keep module database reads in module repositories while services own business rules, authorization, and orchestration of transactions and external side effects.

## Backend checklist
- [x] Add repository functions for auth credential/context lookups and password updates.
- [x] Add repository functions for organization registration lookup and verification reads/writes.
- [x] Add repository functions for organization user lookup and filtered pagination.
- [x] Preserve existing service behavior and tenant-scoped user queries.
- [x] Run the API TypeScript typecheck.

## Scope note
Existing transactional writes in organization registration and user management remain orchestrated in services because they coordinate audit writes and email delivery. Their business behavior and transaction boundaries are unchanged.
