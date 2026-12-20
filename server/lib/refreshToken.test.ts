import assert from 'node:assert/strict';
import { afterEach, describe, it, mock } from 'node:test';

import PlexTvAPI from '@server/api/plextv';
import { getRepository } from '@server/datasource';
import { User } from '@server/entity/User';
import refreshToken from '@server/lib/refreshToken';
import logger from '@server/logger';
import { setupTestDb } from '@server/test/db';

setupTestDb();

describe('RefreshToken', () => {
  afterEach(() => mock.restoreAll());

  it('logs a rejected Plex token ping without waiting for it', async () => {
    const pingError = new Error('Plex ping failed');
    mock.method(PlexTvAPI.prototype, 'pingToken', () =>
      Promise.reject(pingError)
    );
    const logError = mock.method(logger, 'error', () => {});

    const userRepository = getRepository(User);
    const users = await userRepository
      .createQueryBuilder('user')
      .addSelect('user.plexToken')
      .getMany();
    for (const user of users) {
      user.plexToken = user.id === 1 ? 'test-plex-token' : '';
      await userRepository.save(user);
    }

    await refreshToken.run();
    await new Promise((resolve) => setImmediate(resolve));

    assert.strictEqual(logError.mock.callCount(), 1);
    assert.deepStrictEqual(logError.mock.calls[0].arguments, [
      'Failed to ping token',
      {
        label: 'Plex Refresh Token',
        errorMessage: pingError.message,
      },
    ]);
  });
});
