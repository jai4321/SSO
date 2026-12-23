import type { FastifyRequest } from 'fastify';
import { workspaceIdParamSchema } from '@/modules/workspaces/workspaces.schema';
import { assertWorkspaceMembership } from '@/modules/workspaces/workspaces.service';

export const requireWorkspaceMembership = (requireAdmin = false) => async (req: FastifyRequest) => {
  const { id } = workspaceIdParamSchema.parse(req.params);
  await assertWorkspaceMembership(req.currentUser, id, requireAdmin);
};
