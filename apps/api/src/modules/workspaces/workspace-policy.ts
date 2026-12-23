import { ForbiddenError, NotFoundError } from '@/errors/app-error';
import type { OrganizationRole } from '@/types/fastify-jwt';
import type { WorkspaceMemberRole } from './workspaces.types';

export function assertCanAccessWorkspace(
  organizationRole: OrganizationRole,
  membershipRole: WorkspaceMemberRole | undefined,
  requireAdmin = false,
) {
  if (organizationRole === 'SUPERADMIN') return;
  if (!membershipRole) throw new NotFoundError('Workspace not found');
  if (requireAdmin && membershipRole !== 'ADMIN') {
    throw new ForbiddenError('Workspace ADMIN membership is required');
  }
}
