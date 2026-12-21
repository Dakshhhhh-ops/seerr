import assert from 'node:assert/strict';
import { before, beforeEach, describe, it, mock } from 'node:test';

import PlexTvAPI from '@server/api/plextv';
import { getSettings } from '@server/lib/settings';
import { checkUser } from '@server/middleware/auth';
import { setupTestDb } from '@server/test/db';
import type { Express } from 'express';
import express from 'express';
import session from 'express-session';
import request from 'supertest';
import authRoutes from './auth';
import discoverRoutes from './discover';

const watchlistMock = mock.method(
  PlexTvAPI.prototype,
  'getWatchlist',
  async () => ({
    offset: 20,
    size: 20,
    totalSize: 21,
    items: [
      {
        ratingKey: 'rating-key',
        tmdbId: 123,
        type: 'movie' as const,
        title: 'Test movie',
      },
    ],
  })
).mock;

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
  app.use('/discover', discoverRoutes);
  return app;
}

before(() => {
  app = createApp();
});

beforeEach(() => {
  watchlistMock.resetCalls();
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

describe('GET /discover/watchlist', () => {
  it('retrieves and maps the Plex watchlist for the active user', async () => {
    const agent = await loginAs('admin@seerr.dev', 'test1234');

    const res = await agent.get('/discover/watchlist?page=2');

    assert.strictEqual(res.status, 200);
    assert.deepStrictEqual(res.body, {
      page: 2,
      totalPages: 2,
      totalResults: 21,
      results: [
        {
          id: 123,
          ratingKey: 'rating-key',
          title: 'Test movie',
          mediaType: 'movie',
          tmdbId: 123,
        },
      ],
    });
    assert.deepStrictEqual(watchlistMock.calls[0].arguments[0], { offset: 20 });
  });
});
