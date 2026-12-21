import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';

import TheMovieDb from '@server/api/themoviedb';
import { MediaStatus, MediaType } from '@server/constants/media';
import dataSource, { getRepository } from '@server/datasource';
import { Blocklist } from '@server/entity/Blocklist';
import Media from '@server/entity/Media';
import { User } from '@server/entity/User';
import { getSettings } from '@server/lib/settings';
import { checkUser } from '@server/middleware/auth';
import { setupTestDb } from '@server/test/db';
import {
  assertNoCredentials,
  seedUserSettings,
} from '@server/test/userSettings';
import type { Express } from 'express';
import express from 'express';
import session from 'express-session';
import request from 'supertest';
import type { EntityManager, Repository } from 'typeorm';
import { QueryFailedError } from 'typeorm';
import authRoutes from './auth';
import blocklistRoutes from './blocklist';

let app: Express;

function createApp() {
  const app = express();
  app.use(express.json());
  app.use(
    session({
      secret: 'test-secret',
      resave: false,
      saveUninitialized: false,
    })
  );
  app.use(checkUser);
  app.use('/auth', authRoutes);
  app.use('/blocklist', blocklistRoutes);
  app.use(
    (
      err: { status?: number; message?: string },
      _req: express.Request,
      res: express.Response,
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      _next: express.NextFunction
    ) => {
      res
        .status(err.status ?? 500)
        .json({ status: err.status ?? 500, message: err.message });
    }
  );
  return app;
}

before(async () => {
  app = createApp();
});

setupTestDb();

async function loginAs(email: string, password: string) {
  const settings = getSettings();
  const priorLocalLogin = settings.main.localLogin;
  settings.main.localLogin = true;

  try {
    const agent = request.agent(app);
    const res = await agent.post('/auth/local').send({ email, password });
    assert.strictEqual(res.status, 200);
    return agent;
  } finally {
    settings.main.localLogin = priorLocalLogin;
  }
}

describe('POST /blocklist', () => {
  it('returns 412 when an item is already blocklisted', async () => {
    const user = await getRepository(User).findOneOrFail({
      where: { email: 'admin@seerr.dev' },
    });
    const admin = await loginAs('admin@seerr.dev', 'test1234');
    const blocklistItem = {
      tmdbId: 12345,
      mediaType: MediaType.MOVIE,
      title: 'Blocked Movie',
      user: user.id,
    };

    const firstResponse = await admin.post('/blocklist').send(blocklistItem);
    const duplicateResponse = await admin
      .post('/blocklist')
      .send(blocklistItem);

    assert.strictEqual(firstResponse.status, 201);
    assert.strictEqual(duplicateResponse.status, 412);
    assert.strictEqual(
      duplicateResponse.body.message,
      'Item already blocklisted'
    );
  });

  it('returns 409 for a non-constraint query error', async (t) => {
    const admin = await loginAs('admin@seerr.dev', 'test1234');
    const driverError = Object.assign(new Error('database error'), {
      code: 'SQLITE_ERROR',
    });
    t.mock.method(Blocklist, 'addToBlocklist', async () => {
      throw new QueryFailedError('INSERT INTO blocklist', [], driverError);
    });

    const response = await admin.post('/blocklist').send({
      tmdbId: 12345,
      mediaType: MediaType.MOVIE,
      title: 'Blocked Movie',
      user: 1,
    });

    assert.strictEqual(response.status, 409);
    assert.strictEqual(response.body.message, 'Something wrong');
  });
});

describe('POST /blocklist/collection/:id', () => {
  it('handles a duplicate constraint error while adding a collection', async (t) => {
    const admin = await loginAs('admin@seerr.dev', 'test1234');
    let blocklistLookupCount = 0;
    let mediaSaveCount = 0;
    const blocklistItem = new Blocklist({
      tmdbId: 23456,
      mediaType: MediaType.MOVIE,
      title: 'Collection Movie',
    });
    const blocklistRepository = {
      find: async () => [],
      save: async () => {
        const driverError = Object.assign(new Error('constraint failed'), {
          code: 'SQLITE_CONSTRAINT_UNIQUE',
        });
        throw new QueryFailedError('INSERT INTO blocklist', [], driverError);
      },
      findOne: async () => {
        blocklistLookupCount += 1;
        return blocklistItem;
      },
    } as unknown as Repository<Blocklist>;
    const mediaRepository = {
      find: async () => [],
      save: async () => {
        mediaSaveCount += 1;
      },
    } as unknown as Repository<Media>;
    const manager = {
      getRepository: (entity: typeof Blocklist | typeof Media) =>
        entity === Blocklist ? blocklistRepository : mediaRepository,
    } as unknown as EntityManager;

    t.mock.method(TheMovieDb.prototype, 'getCollection', async () => ({
      id: 1,
      parts: [{ id: 23456, title: 'Collection Movie' }],
    }));
    t.mock.method(
      dataSource,
      'transaction',
      async (
        runInTransaction: (entityManager: EntityManager) => Promise<unknown>
      ) => runInTransaction(manager)
    );

    const response = await admin.post('/blocklist/collection/1');

    assert.strictEqual(response.status, 201);
    assert.strictEqual(blocklistLookupCount, 1);
    assert.strictEqual(mediaSaveCount, 1);
  });
});

describe('GET /blocklist/:id', () => {
  // this route replies with res.send() rather than res.json()
  it('omits notification settings from the blocklisting user', async () => {
    const blocklistUser = await seedUserSettings('demo@seerr.dev');

    const media = await getRepository(Media).save(
      new Media({
        mediaType: MediaType.MOVIE,
        tmdbId: 12345,
        status: MediaStatus.BLOCKLISTED,
        status4k: MediaStatus.UNKNOWN,
      })
    );

    await getRepository(Blocklist).save(
      new Blocklist({
        mediaType: MediaType.MOVIE,
        tmdbId: 12345,
        title: 'Blocked Movie',
        user: blocklistUser,
        media,
      })
    );

    const admin = await loginAs('admin@seerr.dev', 'test1234');
    const res = await admin.get('/blocklist/12345?mediaType=movie');

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.user.email, 'demo@seerr.dev');
    assert.ok(!('settings' in res.body.user));
    assertNoCredentials(res.body);
  });
});
