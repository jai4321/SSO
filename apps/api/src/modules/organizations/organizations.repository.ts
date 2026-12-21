import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { organizations, users } from '@/db/schema';
import { db } from '@/lib/db';

export const findUserWithOrganizationByEmail = (email: string) =>
  db
    .select({ id: users.id, organizationId: users.organizationId, isVerified: organizations.isVerified })
    .from(users)
    .innerJoin(organizations, eq(users.organizationId, organizations.id))
    .where(and(sql`lower(${users.email}) = ${email.toLowerCase()}`, isNull(users.deletedAt)))
    .limit(1);

export const verifyOrganizationByToken = (tokenHash: string, now: Date) =>
  db
    .update(organizations)
    .set({ isVerified: true, verificationTokenHash: null, verificationTokenExpiresAt: null })
    .where(and(
      eq(organizations.verificationTokenHash, tokenHash),
      eq(organizations.isVerified, false),
      gt(organizations.verificationTokenExpiresAt, now),
    ))
    .returning({ id: organizations.id });

export const findUninitializedSuperadmin = (organizationId: string) =>
  db
    .select({ id: users.id })
    .from(users)
    .where(and(
      eq(users.organizationId, organizationId),
      eq(users.organizationRole, 'SUPERADMIN'),
      isNull(users.passwordHash),
      isNull(users.deletedAt),
    ))
    .limit(1);

export const findPendingVerificationByEmail = (email: string) =>
  db
    .select({
      userId: users.id,
      userName: users.name,
      organizationId: organizations.id,
      organizationName: organizations.name,
      isVerified: organizations.isVerified,
    })
    .from(users)
    .innerJoin(organizations, eq(users.organizationId, organizations.id))
    .where(and(sql`lower(${users.email}) = ${email.toLowerCase()}`, isNull(users.deletedAt)))
    .limit(1);

export const updateVerificationToken = (organizationId: string, tokenHash: string, expiresAt: Date) =>
  db
    .update(organizations)
    .set({ verificationTokenHash: tokenHash, verificationTokenExpiresAt: expiresAt })
    .where(eq(organizations.id, organizationId));
