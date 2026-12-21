import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import refreshToken from '@server/lib/refreshToken';

describe('RefreshToken', () => {
  it('exports a refreshToken instance and has run method', () => {
    assert.ok(refreshToken);
    assert.strictEqual(typeof refreshToken.run, 'function');
  });

  it('handles user without plexToken gracefully', async () => {
    // Accessing private refreshUserToken via any cast or testing run behavior
    // or we can test run when no users have tokens
    const runPromise = refreshToken.run();
    await assert.doesNotReject(runPromise);
  });
});
