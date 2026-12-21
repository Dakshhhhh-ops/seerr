import { MediaServerType } from '@server/constants/server';
import blocklistedTagsProcessor from '@server/job/blocklistedTagsProcessor';
import { scheduledJobs, startJobs } from '@server/job/schedule';
import availabilitySync from '@server/lib/availabilitySync';
import downloadTracker from '@server/lib/downloadtracker';
import ImageProxy from '@server/lib/imageproxy';
import refreshToken from '@server/lib/refreshToken';
import {
  jellyfinFullScanner,
  jellyfinRecentScanner,
} from '@server/lib/scanners/jellyfin';
import { plexFullScanner, plexRecentScanner } from '@server/lib/scanners/plex';
import { radarrScanner } from '@server/lib/scanners/radarr';
import { sonarrScanner } from '@server/lib/scanners/sonarr';
import { getSettings } from '@server/lib/settings';
import logger from '@server/logger';
import assert from 'node:assert';
import { afterEach, describe, it, mock } from 'node:test';

const originalMediaServerType = getSettings().main.mediaServerType;

afterEach(() => {
  scheduledJobs.forEach((scheduledJob) => scheduledJob.job.cancel());
  scheduledJobs.length = 0;
  getSettings().main = {
    ...getSettings().main,
    mediaServerType: originalMediaServerType,
  };
  mock.restoreAll();
});

const rejectWith = (message: string) => async () => {
  throw new Error(message);
};

const invokeJobs = (ids: string[]) => {
  ids.forEach((id) => {
    const scheduledJob = scheduledJobs.find((job) => job.id === id);
    assert.ok(scheduledJob, `Expected ${id} to be scheduled`);
    scheduledJob.job.invoke();
  });
};

const expectLoggedErrors = (
  logError: ReturnType<typeof mock.method>,
  expected: [string, string, string][]
) => {
  assert.strictEqual(logError.mock.callCount(), expected.length);
  expected.forEach(([message, label, errorMessage]) => {
    const loggedError = logError.mock.calls.find(
      (call) => call.arguments[0] === message
    );
    assert.ok(loggedError, `Expected logger.error: ${message}`);
    assert.deepStrictEqual(loggedError.arguments, [
      message,
      { label, errorMessage },
    ]);
  });
};

const mockFailingOperations = () => {
  mock.method(plexRecentScanner, 'run', rejectWith('plex-recent failure'));
  mock.method(plexFullScanner, 'run', rejectWith('plex-full failure'));
  mock.method(refreshToken, 'run', rejectWith('refresh failure'));
  mock.method(
    jellyfinRecentScanner,
    'run',
    rejectWith('jellyfin-recent failure')
  );
  mock.method(jellyfinFullScanner, 'run', rejectWith('jellyfin-full failure'));
  mock.method(radarrScanner, 'run', rejectWith('radarr failure'));
  mock.method(sonarrScanner, 'run', rejectWith('sonarr failure'));
  mock.method(availabilitySync, 'run', rejectWith('availability failure'));
  mock.method(
    downloadTracker,
    'resetDownloadTracker',
    rejectWith('reset failure')
  );
  mock.method(ImageProxy, 'clearCache', async (key: string) => {
    throw new Error(`${key} cache failure`);
  });
  mock.method(blocklistedTagsProcessor, 'run', rejectWith('blocklist failure'));
};

describe('scheduled job promise failures', () => {
  it('logs rejected Plex and shared job operations', async () => {
    getSettings().main = {
      ...getSettings().main,
      mediaServerType: MediaServerType.PLEX,
    };
    mockFailingOperations();
    const logError = mock.method(logger, 'error', () => undefined);

    startJobs();
    invokeJobs([
      'plex-recently-added-scan',
      'plex-full-scan',
      'plex-refresh-token',
      'radarr-scan',
      'sonarr-scan',
      'availability-sync',
      'download-sync-reset',
      'image-cache-cleanup',
      'process-blocklisted-tags',
    ]);
    await new Promise<void>((resolve) => setImmediate(resolve));

    expectLoggedErrors(logError, [
      [
        'Failed to run Plex Recently Added Scan',
        'Plex Recently Added Scan',
        'plex-recent failure',
      ],
      [
        'Failed to run Plex Full Library Scan',
        'Plex Full Library Scan',
        'plex-full failure',
      ],
      [
        'Failed to run Plex Refresh Token',
        'Plex Refresh Token',
        'refresh failure',
      ],
      ['Failed to run Radarr Scan', 'Radarr Scan', 'radarr failure'],
      ['Failed to run Sonarr Scan', 'Sonarr Scan', 'sonarr failure'],
      [
        'Failed to run Media Availability Sync',
        'Media Availability Sync',
        'availability failure',
      ],
      ['Failed to reset Download Sync', 'Download Sync Reset', 'reset failure'],
      [
        'Failed to clear TMDB image cache',
        'Image Cache Cleanup',
        'tmdb cache failure',
      ],
      [
        'Failed to clear TVDB image cache',
        'Image Cache Cleanup',
        'tvdb cache failure',
      ],
      [
        'Failed to clear user avatar image cache',
        'Image Cache Cleanup',
        'avatar cache failure',
      ],
      [
        'Failed to process blocklisted tags',
        'Process Blocklisted Tags',
        'blocklist failure',
      ],
    ]);
  });

  it('logs rejected Jellyfin job operations', async () => {
    getSettings().main = {
      ...getSettings().main,
      mediaServerType: MediaServerType.JELLYFIN,
    };
    mockFailingOperations();
    const logError = mock.method(logger, 'error', () => undefined);

    startJobs();
    invokeJobs(['jellyfin-recently-added-scan', 'jellyfin-full-scan']);
    await new Promise<void>((resolve) => setImmediate(resolve));

    expectLoggedErrors(logError, [
      [
        'Failed to run Jellyfin Recently Added Scan',
        'Jellyfin Recently Added Scan',
        'jellyfin-recent failure',
      ],
      [
        'Failed to run Jellyfin Full Library Scan',
        'Jellyfin Full Library Scan',
        'jellyfin-full failure',
      ],
    ]);
  });
});
