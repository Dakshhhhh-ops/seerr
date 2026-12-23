import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import RadarrAPI from '@server/api/servarr/radarr';
import SonarrAPI from '@server/api/servarr/sonarr';
import downloadTracker from '@server/lib/downloadtracker';
import type { RadarrSettings, SonarrSettings } from '@server/lib/settings';
import { getSettings } from '@server/lib/settings';
import { setupTestDb } from '@server/test/db';

let getQueueRadarrImpl: () => Promise<unknown[]> = async () => [];
const refreshMonitoredRadarrImpl: () => Promise<void> = async () => {};

Object.defineProperty(RadarrAPI.prototype, 'getQueue', {
  get() {
    return async () => getQueueRadarrImpl();
  },
  set() {},
  configurable: true,
});

Object.defineProperty(RadarrAPI.prototype, 'refreshMonitoredDownloads', {
  get() {
    return async () => refreshMonitoredRadarrImpl();
  },
  set() {},
  configurable: true,
});

let getQueueSonarrImpl: () => Promise<unknown[]> = async () => [];
const refreshMonitoredSonarrImpl: () => Promise<void> = async () => {};

Object.defineProperty(SonarrAPI.prototype, 'getQueue', {
  get() {
    return async () => getQueueSonarrImpl();
  },
  set() {},
  configurable: true,
});

Object.defineProperty(SonarrAPI.prototype, 'refreshMonitoredDownloads', {
  get() {
    return async () => refreshMonitoredSonarrImpl();
  },
  set() {},
  configurable: true,
});

describe('DownloadTracker', () => {
  beforeEach(async () => {
    await setupTestDb();
    await downloadTracker.resetDownloadTracker();
  });

  it('updates radarr and sonarr downloads successfully', async () => {
    const settings = getSettings();
    settings.radarr = [
      {
        id: 1,
        name: 'Radarr Server',
        hostname: 'localhost',
        port: 7878,
        baseUrl: '',
        apiKey: 'test',
        syncEnabled: true,
        isDefault: true,
      } as RadarrSettings,
    ];
    settings.sonarr = [
      {
        id: 1,
        name: 'Sonarr Server',
        hostname: 'localhost',
        port: 8989,
        baseUrl: '',
        apiKey: 'test',
        syncEnabled: true,
        isDefault: true,
      } as SonarrSettings,
    ];

    getQueueRadarrImpl = async () => [
      {
        movieId: 123,
        estimatedCompletionTime: '2026-01-01T00:00:00Z',
        size: 1000,
        sizeleft: 500,
        status: 'Downloading',
        timeleft: '00:10:00',
        title: 'Test Movie',
        downloadId: 'abc123radarr',
      },
    ];

    getQueueSonarrImpl = async () => [
      {
        seriesId: 456,
        estimatedCompletionTime: '2026-01-01T00:00:00Z',
        size: 2000,
        sizeleft: 1000,
        status: 'Downloading',
        timeleft: '00:20:00',
        title: 'Test Series',
        episode: {
          seasonNumber: 1,
          episodeNumber: 1,
          absoluteEpisodeNumber: 1,
          id: 1,
        },
        downloadId: 'abc123sonarr',
      },
    ];

    await downloadTracker.updateDownloads();

    const movieProgress = downloadTracker.getMovieProgress(1, 123);
    assert.strictEqual(movieProgress.length, 1);
    assert.strictEqual(movieProgress[0].title, 'Test Movie');

    const seriesProgress = downloadTracker.getSeriesProgress(1, 456);
    assert.strictEqual(seriesProgress.length, 1);
    assert.strictEqual(seriesProgress[0].title, 'Test Series');
  });

  it('handles errors gracefully when radarr or sonarr fail', async () => {
    const settings = getSettings();
    settings.radarr = [
      {
        id: 1,
        name: 'Radarr Server',
        hostname: 'localhost',
        port: 7878,
        baseUrl: '',
        apiKey: 'test',
        syncEnabled: true,
        isDefault: true,
      } as RadarrSettings,
    ];
    settings.sonarr = [
      {
        id: 1,
        name: 'Sonarr Server',
        hostname: 'localhost',
        port: 8989,
        baseUrl: '',
        apiKey: 'test',
        syncEnabled: true,
        isDefault: true,
      } as SonarrSettings,
    ];

    getQueueRadarrImpl = async () => {
      throw new Error('Radarr down');
    };
    getQueueSonarrImpl = async () => {
      throw new Error('Sonarr down');
    };

    await downloadTracker.updateDownloads();

    assert.deepStrictEqual(downloadTracker.getMovieProgress(1, 123), []);
    assert.deepStrictEqual(downloadTracker.getSeriesProgress(1, 456), []);
  });
});
