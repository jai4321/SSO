import { and, count, desc, eq, ilike, isNull, or } from 'drizzle-orm';
import { organizations, users } from '@/db/schema';
import { db } from '@/lib/db';
import type { ListUsersQuery } from './users.schema';

export const findOrganizationUser = (organizationId: string, id: string) =>
  db
    .select()
    .from(users)
    .where(and(eq(users.id, id), eq(users.organizationId, organizationId), isNull(users.deletedAt)))
    .limit(1);

export const findOrganizationName = (organizationId: string) =>
  db
    .select({ name: organizations.name })
    .from(organizations)
    .where(eq(organizations.id, organizationId))
    .limit(1);

export async function listOrganizationUsers(
  organizationId: string,
  createdBy: string | undefined,
  query: ListUsersQuery,
) {
  const filters = [eq(users.organizationId, organizationId), isNull(users.deletedAt)];
  if (createdBy) filters.push(eq(users.createdBy, createdBy));
  if (query.search) {
    const escapedSearch = query.search.replace(/[\\%_]/g, '\\$&');
    const pattern = `%${escapedSearch}%`;
    filters.push(or(ilike(users.name, pattern), ilike(users.email, pattern))!);
  }
  if (query.organizationRole) filters.push(eq(users.organizationRole, query.organizationRole));
  if (query.status) filters.push(eq(users.isActive, query.status === 'active'));
  const where = and(...filters);
  const [{ value: total }] = await db.select({ value: count() }).from(users).where(where);
  const rows = await db
    .select()
    .from(users)
    .where(where)
    .orderBy(desc(users.createdAt))
    .limit(query.limit)
    .offset((query.page - 1) * query.limit);
  return { rows, total };
}
