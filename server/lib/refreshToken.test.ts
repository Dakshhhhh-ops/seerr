import PlexTvAPI from '@server/api/plextv';
import { getRepository } from '@server/datasource';
import { User } from '@server/entity/User';
import refreshToken from '@server/lib/refreshToken';
import { setupTestDb } from '@server/test/db';
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

let pingTokenCalled = false;
let pingTokenShouldReject = false;

Object.defineProperty(PlexTvAPI.prototype, 'pingToken', {
  value: async function () {
    pingTokenCalled = true;
    if (pingTokenShouldReject) {
      throw new Error('Ping token failed');
    }
  },
  writable: true,
  configurable: true,
});

setupTestDb();

describe('RefreshToken catch block coverage', () => {
  beforeEach(() => {
    pingTokenCalled = false;
    pingTokenShouldReject = false;
  });

  it('runs successfully when pingToken resolves', async () => {
    const userRepository = getRepository(User);
    const user = await userRepository.findOneOrFail({ where: { id: 1 } });
    user.plexToken = 'token-123';
    user.displayName = 'Test User';
    await userRepository.save(user);

    await refreshToken.run();
    assert.strictEqual(pingTokenCalled, true);
  });

  it('catches and logs error when pingToken rejects', async () => {
    pingTokenShouldReject = true;
    const userRepository = getRepository(User);
    const user = await userRepository.findOneOrFail({ where: { id: 1 } });
    user.plexToken = 'token-123';
    user.displayName = 'Test User';
    await userRepository.save(user);

    await refreshToken.run();
    assert.strictEqual(pingTokenCalled, true);
  });
});
