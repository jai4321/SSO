import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import {
  type AuthUserCache,
} from '@/modules/auth/auth.service';
import type { AuthenticatedUser } from '@/modules/auth/auth.service';

process.env.DATABASE_URL = 'postgres://postgres:postgres@127.0.0.1:5432/onesysuser';
process.env.REDIS_URL = 'redis://127.0.0.1:6379';
process.env.JWT_SECRET = 'test-jwt-secret';

const authServicePromise = import('@/modules/auth/auth.service');
let createCachedAuthUserLoader: typeof import('@/modules/auth/auth.service').createCachedAuthUserLoader;
let invalidateCachedAuthUser: typeof import('@/modules/auth/auth.service').invalidateCachedAuthUser;

before(async () => {
  const authService = await authServicePromise;
  createCachedAuthUserLoader = authService.createCachedAuthUserLoader;
  invalidateCachedAuthUser = authService.invalidateCachedAuthUser;
});

after(async () => {
  const { redis } = await import('@/lib/redis');
  redis.disconnect();
});

class MemoryAuthUserCache implements AuthUserCache {
  readonly values = new Map<string, string>();
  readonly expirations = new Map<string, number>();
  failReads = false;

  async get(key: string) {
    if (this.failReads) throw new Error('Redis unavailable');
    return this.values.get(key) ?? null;
  }

  async set(key: string, value: string, expiryMode: 'EXAT', expiresAt: number) {
    assert.equal(expiryMode, 'EXAT');
    this.values.set(key, value);
    this.expirations.set(key, expiresAt);
    return 'OK';
  }

  async del(key: string) {
    this.expirations.delete(key);
    return Number(this.values.delete(key));
  }
}

const authUser: AuthenticatedUser = {
  id: 'user-1',
  organizationId: 'org-1',
  organizationRole: 'ADMIN',
  permissions: ['organization.users.read'],
};

const cacheKey = 'auth:user:user-1';

test('auth-user cache hit returns the cached context without loading from the database', async () => {
  const cache = new MemoryAuthUserCache();
  cache.values.set(cacheKey, JSON.stringify(authUser));
  const originalExpiration = Math.floor(Date.now() / 1000) + 60;
  cache.expirations.set(cacheKey, originalExpiration);
  let databaseReads = 0;
  const load = createCachedAuthUserLoader(async () => {
    databaseReads += 1;
    return authUser;
  }, cache);
  const expiresAt = Math.floor(Date.now() / 1000) + 300;

  const result = await load(authUser.id, expiresAt);

  assert.deepEqual(result, authUser);
  assert.equal(databaseReads, 0);
  assert.equal(cache.expirations.get(cacheKey), originalExpiration);
});

test('auth-user cache miss loads from the database and stores until the access token expires', async () => {
  const cache = new MemoryAuthUserCache();
  let databaseReads = 0;
  const load = createCachedAuthUserLoader(async () => {
    databaseReads += 1;
    return authUser;
  }, cache);
  const expiresAt = Math.floor(Date.now() / 1000) + 600;

  const result = await load(authUser.id, expiresAt);

  assert.deepEqual(result, authUser);
  assert.equal(databaseReads, 1);
  assert.deepEqual(JSON.parse(cache.values.get(cacheKey)!), authUser);
  assert.equal(cache.expirations.get(cacheKey), expiresAt);
});

test('invalid cached data is discarded and reloaded from the database', async () => {
  const cache = new MemoryAuthUserCache();
  cache.values.set(cacheKey, JSON.stringify({ ...authUser, id: 'another-user' }));
  let databaseReads = 0;
  const load = createCachedAuthUserLoader(async () => {
    databaseReads += 1;
    return authUser;
  }, cache);

  const result = await load(authUser.id, Math.floor(Date.now() / 1000) + 300);

  assert.deepEqual(result, authUser);
  assert.equal(databaseReads, 1);
  assert.deepEqual(JSON.parse(cache.values.get(cacheKey)!), authUser);
});

test('cached context from a different organization is discarded and reloaded', async () => {
  const cache = new MemoryAuthUserCache();
  cache.values.set(cacheKey, JSON.stringify({ ...authUser, organizationId: 'other-org' }));
  let databaseReads = 0;
  const load = createCachedAuthUserLoader(async () => {
    databaseReads += 1;
    return authUser;
  }, cache);

  const result = await load(authUser.id, Math.floor(Date.now() / 1000) + 300, authUser.organizationId);

  assert.deepEqual(result, authUser);
  assert.equal(databaseReads, 1);
  assert.deepEqual(JSON.parse(cache.values.get(cacheKey)!), authUser);
});

test('Redis read failure falls back to the database', async () => {
  const cache = new MemoryAuthUserCache();
  cache.failReads = true;
  let databaseReads = 0;
  const load = createCachedAuthUserLoader(async () => {
    databaseReads += 1;
    return authUser;
  }, cache);

  const result = await load(authUser.id, Math.floor(Date.now() / 1000) + 300);

  assert.deepEqual(result, authUser);
  assert.equal(databaseReads, 1);
});

test('expired or missing token expiry bypasses the cache', async () => {
  const cache = new MemoryAuthUserCache();
  cache.values.set(cacheKey, JSON.stringify(authUser));
  let databaseReads = 0;
  const load = createCachedAuthUserLoader(async () => {
    databaseReads += 1;
    return authUser;
  }, cache);

  await load(authUser.id, Math.floor(Date.now() / 1000) - 1);

  assert.equal(databaseReads, 1);
  assert.equal(cache.expirations.has(cacheKey), false);
});

test('auth-user cache invalidation deletes the user-scoped entry', async () => {
  const cache = new MemoryAuthUserCache();
  cache.values.set(cacheKey, JSON.stringify(authUser));

  await invalidateCachedAuthUser(authUser.id, cache);

  assert.equal(cache.values.has(cacheKey), false);
});
