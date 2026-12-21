import { createHash } from 'node:crypto';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { env } from '@/config/env';
import { BadRequestError, ForbiddenError, UnauthorizedError } from '@/errors/app-error';
import { redis } from '@/lib/redis';
import type { OrganizationRole } from '@/types/fastify-jwt';
import { findAuthUserById, findCredentialsByEmail, findPermissionsForRole, updateUserPassword } from './auth.repository';

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const sessionKey = (userId: string, tokenId: string) => `session:${userId}:${tokenId}`;

export interface AuthUser {
  id: string;
  organizationId: string;
  organizationRole: OrganizationRole;
}

export interface AuthenticatedUser extends AuthUser {
  permissions: string[];
}

export interface AuthUserCache {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, expiryMode: 'EXAT', expiresAt: number): Promise<unknown>;
  del(key: string): Promise<number>;
}

const cachedAuthUserSchema = z.object({
  id: z.string().min(1),
  organizationId: z.string().min(1),
  organizationRole: z.enum(['SUPERADMIN', 'ADMIN', 'MEMBER']),
  permissions: z.array(z.string()),
});

const authUserCacheKey = (userId: string) => `auth:user:${userId}`;

/** Cache auth context, falling back to PostgreSQL whenever Redis misses or fails. */
export function createCachedAuthUserLoader(
  loadFromDatabase: (userId: string) => Promise<AuthenticatedUser>,
  cache: AuthUserCache,
) {
  return async (
    userId: string,
    tokenExpiresAt?: number,
    expectedOrganizationId?: string,
  ): Promise<AuthenticatedUser> => {
    const cacheExpiresAt =
      tokenExpiresAt !== undefined && tokenExpiresAt > Math.floor(Date.now() / 1000)
        ? tokenExpiresAt
        : undefined;
    const key = authUserCacheKey(userId);

    if (cacheExpiresAt !== undefined) {
      try {
        const cachedValue = await cache.get(key);
        if (cachedValue) {
          let parsedUser: AuthenticatedUser | undefined;
          try {
            parsedUser = cachedAuthUserSchema.parse(JSON.parse(cachedValue));
          } catch (error) {
            console.warn('[auth] Discarding malformed cached user context', error);
          }

          if (
            parsedUser?.id === userId &&
            (!expectedOrganizationId || parsedUser.organizationId === expectedOrganizationId)
          ) {
            // Cache hits do not extend the original token-bounded lifetime.
            return parsedUser;
          }

          try {
            await cache.del(key);
          } catch (error) {
            console.warn('[auth] Failed to remove invalid cached user context', error);
          }
        }
      } catch (error) {
        console.warn('[auth] Failed to read cached user context; loading from PostgreSQL', error);
      }
    }

    const user = await loadFromDatabase(userId);

    if (cacheExpiresAt !== undefined) {
      try {
        await cache.set(key, JSON.stringify(user), 'EXAT', cacheExpiresAt);
      } catch (error) {
        console.warn('[auth] Failed to cache user context; continuing with PostgreSQL result', error);
      }
    }

    return user;
  };
}

export async function invalidateCachedAuthUser(userId: string, cache: AuthUserCache) {
  try {
    await cache.del(authUserCacheKey(userId));
  } catch (error) {
    console.warn('[auth] Failed to invalidate cached user context', error);
  }
}

export async function validateCredentials(email: string, password: string): Promise<AuthUser> {
  const [row] = await findCredentialsByEmail(email);

  if (!row || !row.passwordHash) throw new UnauthorizedError('Invalid email or password');

  const matches = await bcrypt.compare(password, row.passwordHash);
  if (!matches) throw new UnauthorizedError('Invalid email or password');

  if (!row.isActive) throw new ForbiddenError('Your account has been deactivated');
  if (!row.organizationIsVerified) {
    throw new ForbiddenError('Organization is not verified yet. Check your verification email.');
  }

  return { id: row.id, organizationId: row.organizationId, organizationRole: row.organizationRole };
}

async function loadAuthUserById(id: string): Promise<AuthenticatedUser> {
  const [row] = await findAuthUserById(id);

  if (!row || !row.isActive) throw new UnauthorizedError('Account is deactivated or no longer exists');
  if (!row.organizationIsVerified) throw new ForbiddenError('Organization is not verified yet');

  const grants = await findPermissionsForRole(row.organizationRole);

  return {
    id: row.id,
    organizationId: row.organizationId,
    organizationRole: row.organizationRole,
    permissions: grants.map(({ key }) => key),
  };
}

export const getAuthUserById = createCachedAuthUserLoader(loadAuthUserById, redis);

export function invalidateAuthUserCache(userId: string) {
  return invalidateCachedAuthUser(userId, redis);
}

export async function storeSession(userId: string, tokenId: string, refreshToken: string) {
  await redis.set(
    sessionKey(userId, tokenId),
    hashToken(refreshToken),
    'EX',
    env.REFRESH_TOKEN_TTL_SECONDS,
  );
}

// Single-use rotation: GETDEL validates and revokes the old session atomically.
export async function rotateSession(userId: string, tokenId: string, presentedRefreshToken: string) {
  const stored = await redis.getdel(sessionKey(userId, tokenId));
  if (!stored || stored !== hashToken(presentedRefreshToken)) {
    throw new UnauthorizedError('Refresh token is invalid or has been revoked');
  }
}

export async function removeSession(userId: string, tokenId: string) {
  await redis.del(sessionKey(userId, tokenId));
}

export async function setPassword(token: string, password: string) {
  const userId = await redis.getdel(`set-password:${hashToken(token)}`);
  if (!userId) throw new BadRequestError('Set-password link is invalid or has expired');

  const passwordHash = await bcrypt.hash(password, env.BCRYPT_SALT_ROUNDS);
  const [updated] = await updateUserPassword(userId, passwordHash);

  if (!updated) throw new BadRequestError('Set-password link is invalid or has expired');
}
