import { and, eq, sql } from 'drizzle-orm';
import { auditEvents, workspaceMembers, workspaces } from '@/db/schema';
import { ForbiddenError, NotFoundError } from '@/errors/app-error';
import { db } from '@/lib/db';
import { auditEventValues, recordAuditEvent } from '@/lib/audit';
import type { OrganizationRole } from '@/types/fastify-jwt';
import type { CreateWorkspaceInput, InviteWorkspaceMemberInput } from './workspaces.schema';
import { assertCanAccessWorkspace } from './workspace-policy';
import {
  findOrganizationUserForWorkspace,
  findWorkspaceById,
  findWorkspaceMember,
  listVisibleWorkspaces,
  listInviteableWorkspaceUsers,
  listWorkspaceMembers,
} from './workspaces.repository';

export interface WorkspaceActor {
  id: string;
  name: string;
  organizationId: string;
  organizationRole: OrganizationRole;
  permissions: string[];
}

const workspaceNotFound = () => new NotFoundError('Workspace not found');

export async function getWorkspaceAccess(actor: WorkspaceActor, workspaceId: string, requireAdmin = false) {
  const [workspace] = await findWorkspaceById(actor.organizationId, workspaceId);
  if (!workspace) throw workspaceNotFound();

  const [membership] = await findWorkspaceMember(workspaceId, actor.id);
  assertCanAccessWorkspace(actor.organizationRole, membership?.membershipRole, requireAdmin);

  return { workspace, membership };
}

async function recordSuperadminOverride(
  actor: WorkspaceActor,
  workspaceId: string,
  operation: string,
) {
  await recordAuditEvent({
    organizationId: actor.organizationId,
    actorUserId: actor.id,
    eventType: 'authorization.superadmin_override',
    resourceType: 'workspace',
    resourceId: workspaceId,
    details: { operation },
  });
}

export async function createWorkspace(actor: WorkspaceActor, input: CreateWorkspaceInput) {
  const [workspace] = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(workspaces)
      .values({ organizationId: actor.organizationId, createdBy: actor.id, name: input.name })
      .returning();
    await tx.insert(workspaceMembers).values({
      workspaceId: created.id,
      userId: actor.id,
      membershipRole: 'ADMIN',
      invitedBy: actor.id,
    });
    await tx.insert(auditEvents).values(
      auditEventValues({
        organizationId: actor.organizationId,
        actorUserId: actor.id,
        eventType: 'workspace.created',
        resourceType: 'workspace',
        resourceId: created.id,
        details: { name: created.name },
      }),
    );
    return [created];
  });
  return { ...workspace, createdByName: actor.name, membershipRole: 'ADMIN' as const };
}

export async function listWorkspaces(actor: WorkspaceActor) {
  const rows = await listVisibleWorkspaces(
    actor.organizationId,
    actor.id,
    actor.organizationRole === 'SUPERADMIN',
  );
  if (
    actor.organizationRole === 'SUPERADMIN' &&
    rows.some(({ membershipRole }) => membershipRole === null)
  ) {
    await recordAuditEvent({
      organizationId: actor.organizationId,
      actorUserId: actor.id,
      eventType: 'authorization.superadmin_override',
      resourceType: 'workspace_collection',
      details: { operation: 'workspace.list', rowsReturned: rows.length },
    });
  }
  return {
    workspaces: rows.map(({ workspace, membershipRole, createdByName }) => ({
      ...workspace,
      createdByName,
      membershipRole,
    })),
  };
}

export async function getWorkspace(actor: WorkspaceActor, workspaceId: string) {
  const { workspace, membership } = await getWorkspaceAccess(actor, workspaceId);
  if (actor.organizationRole === 'SUPERADMIN' && !membership) {
    await recordSuperadminOverride(actor, workspaceId, 'workspace.read');
  }
  const members = await listWorkspaceMembers(workspaceId);
  return { ...workspace, membershipRole: membership?.membershipRole ?? null, members };
}

export async function getInviteableWorkspaceUsers(
  actor: WorkspaceActor,
  workspaceId: string,
  search?: string,
) {
  const { membership } = await getWorkspaceAccess(actor, workspaceId, true);
  if (actor.organizationRole === 'SUPERADMIN' && !membership) {
    await recordSuperadminOverride(actor, workspaceId, 'workspace.inviteable_users.read');
  }
  return {
    users: await listInviteableWorkspaceUsers(actor.organizationId, workspaceId, search),
  };
}

export async function inviteWorkspaceMember(
  actor: WorkspaceActor,
  workspaceId: string,
  input: InviteWorkspaceMemberInput,
) {
  const { membership } = await getWorkspaceAccess(actor, workspaceId, true);
  const [target] = await findOrganizationUserForWorkspace(actor.organizationId, input.userId);
  if (!target) throw new NotFoundError('Organization user not found');
  if (target.id === actor.id) throw new ForbiddenError('You are already a member of this workspace');

  const [existing] = await findWorkspaceMember(workspaceId, target.id);
  if (existing) throw new ForbiddenError('User is already a member of this workspace');

  const [created] = await db.transaction(async (tx) => {
    const [member] = await tx
      .insert(workspaceMembers)
      .values({
        workspaceId,
        userId: target.id,
        membershipRole: input.membershipRole,
        invitedBy: actor.id,
      })
      .returning();
    await tx.insert(auditEvents).values(
      auditEventValues({
        organizationId: actor.organizationId,
        actorUserId: actor.id,
        eventType: 'workspace.member.invited',
        resourceType: 'workspace_member',
        resourceId: target.id,
        details: { workspaceId, membershipRole: input.membershipRole },
      }),
    );
    if (actor.organizationRole === 'SUPERADMIN' && !membership) {
      await tx.insert(auditEvents).values(
        auditEventValues({
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          eventType: 'authorization.superadmin_override',
          resourceType: 'workspace',
          resourceId: workspaceId,
          details: { operation: 'workspace.member.invite' },
        }),
      );
    }
    return [member];
  });
  return created;
}

export async function removeWorkspaceMember(actor: WorkspaceActor, workspaceId: string, userId: string) {
  const { membership } = await getWorkspaceAccess(actor, workspaceId, true);
  const [target] = await findOrganizationUserForWorkspace(actor.organizationId, userId);
  if (!target) throw new NotFoundError('Workspace member not found');
  const [removed] = await findWorkspaceMember(workspaceId, userId);
  if (!removed) throw new NotFoundError('Workspace member not found');

  await db.transaction(async (tx) => {
    // Lock the workspace so concurrent removals cannot both remove its last ADMIN.
    await tx.select({ id: workspaces.id }).from(workspaces).where(eq(workspaces.id, workspaceId)).for('update');
    if (removed.membershipRole === 'ADMIN') {
      const [adminCount] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(workspaceMembers)
        .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.membershipRole, 'ADMIN')));
      if ((adminCount?.count ?? 0) <= 1) {
        throw new ForbiddenError('A workspace must keep at least one ADMIN member');
      }
    }
    await tx
      .delete(workspaceMembers)
      .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId)));
    await tx.insert(auditEvents).values(
      auditEventValues({
        organizationId: actor.organizationId,
        actorUserId: actor.id,
        eventType: 'workspace.member.removed',
        resourceType: 'workspace_member',
        resourceId: userId,
        details: { workspaceId, membershipRole: removed.membershipRole },
      }),
    );
    if (actor.organizationRole === 'SUPERADMIN' && !membership) {
      await tx.insert(auditEvents).values(
        auditEventValues({
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          eventType: 'authorization.superadmin_override',
          resourceType: 'workspace',
          resourceId: workspaceId,
          details: { operation: 'workspace.member.remove' },
        }),
      );
    }
  });
}

export async function deleteWorkspace(actor: WorkspaceActor, workspaceId: string) {
  const { membership } = await getWorkspaceAccess(actor, workspaceId, true);
  const deletedAt = new Date();
  await db.transaction(async (tx) => {
    await tx.update(workspaces).set({ deletedAt }).where(eq(workspaces.id, workspaceId));
    await tx.insert(auditEvents).values(
      auditEventValues({
        organizationId: actor.organizationId,
        actorUserId: actor.id,
        eventType: 'workspace.deleted',
        resourceType: 'workspace',
        resourceId: workspaceId,
      }),
    );
    if (actor.organizationRole === 'SUPERADMIN' && !membership) {
      await tx.insert(auditEvents).values(
        auditEventValues({
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          eventType: 'authorization.superadmin_override',
          resourceType: 'workspace',
          resourceId: workspaceId,
          details: { operation: 'workspace.delete' },
        }),
      );
    }
  });
  return { id: workspaceId, deletedAt };
}

export async function assertWorkspaceMembership(actor: WorkspaceActor, workspaceId: string, requireAdmin = false) {
  return getWorkspaceAccess(actor, workspaceId, requireAdmin);
}
