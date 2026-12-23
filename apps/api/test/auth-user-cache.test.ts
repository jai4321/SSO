import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { redis } from '@/lib/redis';
import {
  invalidateCachedAuthUser,
  type AuthUserCache,
} from '@/modules/auth/auth.service';

after(() => {
  redis.disconnect();
});

class MemoryAuthUserCache implements AuthUserCache {
  readonly values = new Map<string, string>();

  async get(key: string) {
    return this.values.get(key) ?? null;
  }

  async set(key: string, value: string, _expiryMode: 'EXAT', _expiresAt: number) {
    this.values.set(key, value);
    return 'OK';
  }

  async del(key: string) {
    return Number(this.values.delete(key));
  }
}

test('auth-user cache invalidation deletes the user-scoped entry', async () => {
  const cache = new MemoryAuthUserCache();
  cache.values.set('auth:user:user-1', '{"id":"user-1"}');

  await invalidateCachedAuthUser('user-1', cache);

  assert.equal(cache.values.has('auth:user:user-1'), false);
});
