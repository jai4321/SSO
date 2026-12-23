import { z } from 'zod';

export const workspaceIdParamSchema = z.object({ id: z.string().uuid() });
export const workspaceMemberParamSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
});

export const createWorkspaceSchema = z.object({
  name: z.string().trim().min(1).max(150),
});

export const inviteWorkspaceMemberSchema = z.object({
  userId: z.string().uuid(),
  membershipRole: z.enum(['ADMIN', 'MEMBER']),
});

export const inviteableUsersQuerySchema = z.object({
  search: z.string().trim().max(255).optional(),
});

export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;
export type InviteWorkspaceMemberInput = z.infer<typeof inviteWorkspaceMemberSchema>;
