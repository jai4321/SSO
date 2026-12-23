import { and, eq, ilike, isNull, notExists, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { users, workspaceMembers, workspaces } from '@/db/schema';
import { db } from '@/lib/db';

const workspaceCreators = alias(users, 'workspace_creators');

export const findWorkspaceById = (organizationId: string, workspaceId: string) =>
  db
    .select()
    .from(workspaces)
    .where(and(eq(workspaces.id, workspaceId), eq(workspaces.organizationId, organizationId), isNull(workspaces.deletedAt)))
    .limit(1);

export const findWorkspaceMember = (workspaceId: string, userId: string) =>
  db
    .select()
    .from(workspaceMembers)
    .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId)))
    .limit(1);

export const findOrganizationUserForWorkspace = (organizationId: string, userId: string) =>
  db
    .select({ id: users.id, isActive: users.isActive })
    .from(users)
    .where(and(eq(users.id, userId), eq(users.organizationId, organizationId), isNull(users.deletedAt)))
    .limit(1);

export const listVisibleWorkspaces = (organizationId: string, userId: string, isSuperadmin: boolean) =>
  isSuperadmin
    ? db
        .select({ workspace: workspaces, membershipRole: workspaceMembers.membershipRole, createdByName: workspaceCreators.name })
        .from(workspaces)
        .leftJoin(workspaceMembers, and(eq(workspaceMembers.workspaceId, workspaces.id), eq(workspaceMembers.userId, userId)))
        .leftJoin(workspaceCreators, eq(workspaceCreators.id, workspaces.createdBy))
        .where(and(eq(workspaces.organizationId, organizationId), isNull(workspaces.deletedAt)))
    : db
        .select({ workspace: workspaces, membershipRole: workspaceMembers.membershipRole, createdByName: workspaceCreators.name })
        .from(workspaces)
        .innerJoin(workspaceMembers, and(eq(workspaceMembers.workspaceId, workspaces.id), eq(workspaceMembers.userId, userId)))
        .leftJoin(workspaceCreators, eq(workspaceCreators.id, workspaces.createdBy))
        .where(and(eq(workspaces.organizationId, organizationId), isNull(workspaces.deletedAt)));

export const listWorkspaceMembers = (workspaceId: string) =>
  db
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
      isActive: users.isActive,
      membershipRole: workspaceMembers.membershipRole,
      invitedBy: workspaceMembers.invitedBy,
      createdAt: workspaceMembers.createdAt,
    })
    .from(workspaceMembers)
    .innerJoin(users, eq(users.id, workspaceMembers.userId))
    .where(and(eq(workspaceMembers.workspaceId, workspaceId), isNull(users.deletedAt)));

export async function listInviteableWorkspaceUsers(
  organizationId: string,
  workspaceId: string,
  search?: string,
) {
  const conditions = [
    eq(users.organizationId, organizationId),
    isNull(users.deletedAt),
    notExists(
      db
        .select({ one: sql`1` })
        .from(workspaceMembers)
        .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, users.id))),
    ),
  ];
  if (search) {
    const escaped = search.replace(/[\\%_]/g, '\\$&');
    const pattern = `%${escaped}%`;
    conditions.push(or(ilike(users.name, pattern), ilike(users.email, pattern))!);
  }
  return db
    .select({ id: users.id, name: users.name, email: users.email, isActive: users.isActive })
    .from(users)
    .where(and(...conditions))
    .orderBy(users.name)
    .limit(50);
}

