import { and, eq, isNull, sql } from 'drizzle-orm';
import { organizations, permissions, rolePermissions, users } from '@/db/schema';
import { db } from '@/lib/db';

export const findCredentialsByEmail = (email: string) =>
  db
    .select({
      id: users.id,
      name: users.name,
      organizationId: users.organizationId,
      organizationRole: users.organizationRole,
      passwordHash: users.passwordHash,
      isActive: users.isActive,
      organizationIsVerified: organizations.isVerified,
    })
    .from(users)
    .innerJoin(organizations, eq(users.organizationId, organizations.id))
    .where(and(sql`lower(${users.email}) = ${email.toLowerCase()}`, isNull(users.deletedAt)))
    .limit(1);

export const findAuthUserById = (id: string) =>
  db
    .select({
      id: users.id,
      name: users.name,
      organizationId: users.organizationId,
      organizationRole: users.organizationRole,
      isActive: users.isActive,
      organizationIsVerified: organizations.isVerified,
    })
    .from(users)
    .innerJoin(organizations, eq(users.organizationId, organizations.id))
    .where(and(eq(users.id, id), isNull(users.deletedAt)))
    .limit(1);

export const findPermissionsForRole = (role: typeof users.$inferSelect.organizationRole) =>
  db
    .select({ key: permissions.key })
    .from(rolePermissions)
    .innerJoin(permissions, eq(rolePermissions.permissionKey, permissions.key))
    .where(eq(rolePermissions.role, role));

export const updateUserPassword = (userId: string, passwordHash: string) =>
  db
    .update(users)
    .set({ passwordHash })
    .where(and(eq(users.id, userId), isNull(users.deletedAt)))
    .returning({ id: users.id });
