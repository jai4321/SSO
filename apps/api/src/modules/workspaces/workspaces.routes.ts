import type { FastifyPluginAsync } from 'fastify';
import { ORGANIZATION_PERMISSION } from '@onesys/contracts/keys/organization-permissions';
import { requirePermission } from '@/guards/require-permission';
import { requireWorkspaceMembership } from '@/guards/requireWorkspaceMembership';
import { authenticate } from '@/middlewares/authenticate';
import {
  createWorkspaceSchema,
  inviteWorkspaceMemberSchema,
  inviteableUsersQuerySchema,
  workspaceIdParamSchema,
  workspaceMemberParamSchema,
} from './workspaces.schema';
import {
  createWorkspace,
  deleteWorkspace,
  getWorkspace,
  getInviteableWorkspaceUsers,
  inviteWorkspaceMember,
  listWorkspaces,
  removeWorkspaceMember,
} from './workspaces.service';

const canCreateWorkspaces = requirePermission(ORGANIZATION_PERMISSION.createWorkspace);

export const workspaceRoutes: FastifyPluginAsync = async (app) => {
  app.addHook('preHandler', authenticate);

  app.post('/', { preHandler: canCreateWorkspaces }, async (req, reply) => {
    const input = createWorkspaceSchema.parse(req.body);
    const workspace = await createWorkspace(req.currentUser, input);
    return reply.status(201).send({ workspace });
  });

  app.get('/', async (req) => listWorkspaces(req.currentUser));

  app.get('/:id', { preHandler: requireWorkspaceMembership() }, async (req) => {
    const { id } = workspaceIdParamSchema.parse(req.params);
    return { workspace: await getWorkspace(req.currentUser, id) };
  });

  app.get('/:id/inviteable-users', { preHandler: requireWorkspaceMembership(true) }, async (req) => {
    const { id } = workspaceIdParamSchema.parse(req.params);
    const query = inviteableUsersQuerySchema.parse(req.query);
    return getInviteableWorkspaceUsers(req.currentUser, id, query.search);
  });

  app.post('/:id/invitations', { preHandler: requireWorkspaceMembership(true) }, async (req, reply) => {
    const { id } = workspaceIdParamSchema.parse(req.params);
    const input = inviteWorkspaceMemberSchema.parse(req.body);
    const member = await inviteWorkspaceMember(req.currentUser, id, input);
    return reply.status(201).send({ member });
  });

  app.delete('/:id/members/:userId', { preHandler: requireWorkspaceMembership(true) }, async (req) => {
    const { id, userId } = workspaceMemberParamSchema.parse(req.params);
    await removeWorkspaceMember(req.currentUser, id, userId);
    return { message: 'Workspace member removed' };
  });

  app.delete('/:id', { preHandler: requireWorkspaceMembership(true) }, async (req) => {
    const { id } = workspaceIdParamSchema.parse(req.params);
    await deleteWorkspace(req.currentUser, id);
    return { message: 'Workspace deleted' };
  });
};
