# 1.4 Workspace Creation and Invitations

Requirements: [summary.md](../summary.md) (Backend Task 5, Frontend Task 4). Depends on 1.3.

## Database
- [x] `workspaces`: align columns with spec (`created_by`, `deleted_at`; currently `owner_id`)
- [x] `workspace_members` table
- [x] Migration generated and applied

## Backend
- [x] `POST /api/workspaces` - SUPERADMIN/ADMIN create; creator becomes workspace ADMIN member
- [x] `GET /api/workspaces` - only visible workspaces (SUPERADMIN sees all)
- [x] `GET /api/workspaces/:id`
- [x] `GET /api/workspaces/:id/inviteable-users` - workspace ADMIN/SUPERADMIN user picker, scoped to the organization
- [x] `POST /api/workspaces/:id/invitations` - invite existing org user as ADMIN or MEMBER
- [x] `DELETE /api/workspaces/:id/members/:userId` - reject removal of the final workspace ADMIN
- [x] Workspace delete (soft delete) by workspace ADMIN or SUPERADMIN
- [x] `src/guards/requireWorkspaceMembership.ts`

## Frontend
- [x] Workspace list and create form
- [x] Workspace detail with member invitation and management

## Tests
- [x] Create workspace -> invite ADMIN and MEMBER -> verify visibility and membership-role actions
- [x] Verify that `workspace.products.manage` does not bypass workspace membership checks
- [x] Unit-test workspace access rules for SUPERADMIN, workspace ADMIN, and workspace MEMBER
