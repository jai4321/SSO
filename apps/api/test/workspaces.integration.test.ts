import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import { and, eq, gte, inArray, isNull, or } from 'drizzle-orm';
import { buildApp } from '@/app';
import { organizations, users, workspaceMembers, workspaces, auditEvents } from '@/db/schema';
import { db, pool } from '@/lib/db';
import { redis } from '@/lib/redis';

after(async () => {
  redis.disconnect();
  await pool.end();
});

test('workspace routes create, invite, enforce visibility, remove members, and soft-delete', async (t) => {
  const [superadmin] = await db
    .select({ id: users.id, organizationId: users.organizationId })
    .from(users)
    .innerJoin(organizations, eq(organizations.id, users.organizationId))
    .where(
      and(
        eq(users.organizationRole, 'SUPERADMIN'),
        eq(users.isActive, true),
        isNull(users.deletedAt),
        eq(organizations.isVerified, true),
      ),
    )
    .limit(1);
  if (!superadmin) {
    t.skip('requires an active SUPERADMIN in a verified organization');
    return;
  }

  const temporaryUserIds = [randomUUID(), randomUUID(), randomUUID()];
  const [adminId, memberId, outsiderId] = temporaryUserIds;
  const testStartedAt = new Date();
  const workspaceIds: string[] = [];
  const app = buildApp();
  await app.ready();

  const createToken = (userId: string, role: 'SUPERADMIN' | 'ADMIN' | 'MEMBER') =>
    app.jwt.sign(
      { sub: userId, org: superadmin.organizationId, role, type: 'access' },
      { expiresIn: '5 minutes' },
    );
  const tokenFor = {
    superadmin: createToken(superadmin.id, 'SUPERADMIN'),
    admin: createToken(adminId, 'ADMIN'),
    member: createToken(memberId, 'MEMBER'),
    outsider: createToken(outsiderId, 'MEMBER'),
  };
  const request = (method: string, url: string, token: string, payload?: unknown) =>
    app.inject({
      method,
      url,
      headers: { authorization: `Bearer ${token}` },
      payload,
    });

  try {
    await db.insert(users).values([
      { id: adminId, organizationId: superadmin.organizationId, name: 'Workspace Admin', email: `ws-admin-${adminId}@example.test`, organizationRole: 'ADMIN', createdBy: superadmin.id },
      { id: memberId, organizationId: superadmin.organizationId, name: 'Workspace Member', email: `ws-member-${memberId}@example.test`, organizationRole: 'MEMBER', createdBy: superadmin.id },
      { id: outsiderId, organizationId: superadmin.organizationId, name: 'Workspace Outsider', email: `ws-outsider-${outsiderId}@example.test`, organizationRole: 'MEMBER', createdBy: superadmin.id },
    ]);

    const deniedCreate = await request('POST', '/api/workspaces', tokenFor.member, { name: 'Member cannot create' });
    assert.equal(deniedCreate.statusCode, 403);

    const createdResponse = await request('POST', '/api/workspaces', tokenFor.admin, { name: `Integration ${randomUUID()}` });
    assert.equal(createdResponse.statusCode, 201);
    const workspace = createdResponse.json().workspace as { id: string; membershipRole: string };
    workspaceIds.push(workspace.id);
    assert.equal(workspace.membershipRole, 'ADMIN');

    const inviteable = await request('GET', `/api/workspaces/${workspace.id}/inviteable-users`, tokenFor.admin);
    assert.equal(inviteable.statusCode, 200);
    assert.equal(inviteable.json().users.some((candidate: { id: string }) => candidate.id === memberId), true);
    const memberCannotListInvitees = await request('GET', `/api/workspaces/${workspace.id}/inviteable-users`, tokenFor.member);
    assert.equal(memberCannotListInvitees.statusCode, 404);

    const superadminList = await request('GET', '/api/workspaces', tokenFor.superadmin);
    assert.equal(superadminList.json().workspaces.some((item: { id: string }) => item.id === workspace.id), true);
    const superadminDetail = await request('GET', `/api/workspaces/${workspace.id}`, tokenFor.superadmin);
    assert.equal(superadminDetail.statusCode, 200);

    const inviteAdmin = await request('POST', `/api/workspaces/${workspace.id}/invitations`, tokenFor.admin, {
      userId: memberId,
      membershipRole: 'ADMIN',
    });
    assert.equal(inviteAdmin.statusCode, 201);
    const hiddenBeforeInvite = await request('GET', `/api/workspaces/${workspace.id}`, tokenFor.outsider);
    assert.equal(hiddenBeforeInvite.statusCode, 404);

    const inviteMember = await request('POST', `/api/workspaces/${workspace.id}/invitations`, tokenFor.admin, {
      userId: outsiderId,
      membershipRole: 'MEMBER',
    });
    assert.equal(inviteMember.statusCode, 201);

    const visible = await request('GET', '/api/workspaces', tokenFor.member);
    assert.deepEqual(visible.json().workspaces.map((item: { id: string }) => item.id), [workspace.id]);
    const nonmemberWorkspace = await request('GET', `/api/workspaces/${workspace.id}`, tokenFor.outsider);
    assert.equal(nonmemberWorkspace.statusCode, 200);

    const memberAdminCanManage = await request('DELETE', `/api/workspaces/${workspace.id}/members/${outsiderId}`, tokenFor.member);
    assert.equal(memberAdminCanManage.statusCode, 200);
    const memberRemoval = await request('DELETE', `/api/workspaces/${workspace.id}/members/${memberId}`, tokenFor.admin);
    assert.equal(memberRemoval.statusCode, 200);

    const deleted = await request('DELETE', `/api/workspaces/${workspace.id}`, tokenFor.admin);
    assert.equal(deleted.statusCode, 200);
    const hiddenAfterDelete = await request('GET', '/api/workspaces', tokenFor.superadmin);
    assert.equal(hiddenAfterDelete.json().workspaces.some((item: { id: string }) => item.id === workspace.id), false);
  } finally {
    await db.delete(workspaceMembers).where(inArray(workspaceMembers.workspaceId, workspaceIds));
    await db.delete(auditEvents).where(
      or(
        inArray(auditEvents.resourceId, [...workspaceIds, ...temporaryUserIds]),
        inArray(auditEvents.actorUserId, temporaryUserIds),
        and(
          eq(auditEvents.actorUserId, superadmin.id),
          eq(auditEvents.eventType, 'authorization.superadmin_override'),
          eq(auditEvents.resourceType, 'workspace_collection'),
          gte(auditEvents.createdAt, testStartedAt),
        ),
      ),
    );
    if (workspaceIds.length > 0) {
      await db.delete(workspaces).where(inArray(workspaces.id, workspaceIds));
    }
    await db.delete(users).where(inArray(users.id, temporaryUserIds));
    await redis.del(...temporaryUserIds.map((id) => `auth:user:${id}`));
    await app.close();
  }
});
