import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ForbiddenError, NotFoundError } from '@/errors/app-error';
import { assertCanAccessWorkspace } from '@/modules/workspaces/workspace-policy';

test('SUPERADMIN can access any workspace and perform ADMIN actions', () => {
  assert.doesNotThrow(() => assertCanAccessWorkspace('SUPERADMIN', undefined));
  assert.doesNotThrow(() => assertCanAccessWorkspace('SUPERADMIN', undefined, true));
});

test('workspace ADMIN and MEMBER access follows explicit membership', () => {
  assert.doesNotThrow(() => assertCanAccessWorkspace('ADMIN', 'ADMIN'));
  assert.doesNotThrow(() => assertCanAccessWorkspace('ADMIN', 'ADMIN', true));
  assert.doesNotThrow(() => assertCanAccessWorkspace('MEMBER', 'MEMBER'));
  assert.throws(() => assertCanAccessWorkspace('ADMIN', undefined), NotFoundError);
  assert.throws(() => assertCanAccessWorkspace('MEMBER', undefined), NotFoundError);
});

test('workspace MEMBER cannot perform workspace ADMIN actions', () => {
  assert.throws(() => assertCanAccessWorkspace('MEMBER', 'MEMBER', true), ForbiddenError);
});
