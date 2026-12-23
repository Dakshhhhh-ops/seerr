import assert from 'node:assert/strict';
import { before, describe, it, mock } from 'node:test';

import { jellyfinFullScanner } from '@server/lib/scanners/jellyfin';
import { plexFullScanner } from '@server/lib/scanners/plex';
import type { Express } from 'express';
import express from 'express';
import request from 'supertest';
import settingsRoutes from './index';

let app: Express;

function createApp() {
  const app = express();
  app.use(express.json());
  app.use('/settings', settingsRoutes);
  return app;
}

before(async () => {
  app = createApp();
});

describe('POST /settings/plex/sync', () => {
  it('handles sync start error', async () => {
    mock.method(plexFullScanner, 'run', () =>
      Promise.reject(new Error('Sync failed'))
    );

    const res = await request(app)
      .post('/settings/plex/sync')
      .send({ start: true });

    assert.strictEqual(res.status, 200);
  });
});

describe('POST /settings/jellyfin/sync', () => {
  it('handles sync start error', async () => {
    mock.method(jellyfinFullScanner, 'run', () =>
      Promise.reject(new Error('Sync failed'))
    );

    const res = await request(app)
      .post('/settings/jellyfin/sync')
      .send({ start: true });

    assert.strictEqual(res.status, 200);
  });
});
