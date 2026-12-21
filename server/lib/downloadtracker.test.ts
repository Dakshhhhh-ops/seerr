import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import downloadTracker from '@server/lib/downloadtracker';
import type { RadarrSettings, SonarrSettings } from '@server/lib/settings';
import { getSettings } from '@server/lib/settings';
import logger from '@server/logger';

const originalRadarrServers = getSettings().radarr;
const originalSonarrServers = getSettings().sonarr;
const loggerErrorDescriptor = Object.getOwnPropertyDescriptor(logger, 'error');
const loggedErrors: {
  message: string;
  metadata: Record<string, unknown>;
}[] = [];

beforeEach(() => {
  loggedErrors.length = 0;
  Object.defineProperty(logger, 'error', {
    configurable: true,
    writable: true,
    value: (message: string, metadata: Record<string, unknown>) => {
      loggedErrors.push({ message, metadata });
    },
  });
});

afterEach(() => {
  getSettings().radarr = originalRadarrServers;
  getSettings().sonarr = originalSonarrServers;
});

describe('DownloadTracker rejected updates', () => {
  it('logs failures from starting Radarr and Sonarr updates', async () => {
    const radarrError = new Error('Radarr update failed');
    const sonarrError = new Error('Sonarr update failed');
    const originalRadarrUpdate = Object.getOwnPropertyDescriptor(
      downloadTracker,
      'updateRadarrDownloads'
    );
    const originalSonarrUpdate = Object.getOwnPropertyDescriptor(
      downloadTracker,
      'updateSonarrDownloads'
    );

    Object.defineProperty(downloadTracker, 'updateRadarrDownloads', {
      configurable: true,
      value: () => Promise.reject(radarrError),
    });
    Object.defineProperty(downloadTracker, 'updateSonarrDownloads', {
      configurable: true,
      value: () => Promise.reject(sonarrError),
    });

    try {
      downloadTracker.updateDownloads();
      await new Promise((resolve) => setImmediate(resolve));

      assert.deepStrictEqual(
        loggedErrors.map(({ message, metadata }) => [message, metadata]),
        [
          [
            'Unable to update Radarr downloads',
            { label: 'Download Tracker', message: radarrError.message },
          ],
          [
            'Unable to update Sonarr downloads',
            { label: 'Download Tracker', message: sonarrError.message },
          ],
        ]
      );
    } finally {
      if (originalRadarrUpdate) {
        Object.defineProperty(
          downloadTracker,
          'updateRadarrDownloads',
          originalRadarrUpdate
        );
      } else {
        delete (downloadTracker as unknown as Record<string, unknown>)[
          'updateRadarrDownloads'
        ];
      }
      if (originalSonarrUpdate) {
        Object.defineProperty(
          downloadTracker,
          'updateSonarrDownloads',
          originalSonarrUpdate
        );
      } else {
        delete (downloadTracker as unknown as Record<string, unknown>)[
          'updateSonarrDownloads'
        ];
      }
    }
  });

  it('logs failures while processing Radarr and Sonarr queues', async () => {
    const radarrError = new Error('Radarr queue processing failed');
    const sonarrError = new Error('Sonarr queue processing failed');
    const radarrServer = Object.defineProperty({}, 'syncEnabled', {
      get() {
        throw radarrError;
      },
    }) as RadarrSettings;
    const sonarrServer = Object.defineProperty({}, 'syncEnabled', {
      get() {
        throw sonarrError;
      },
    }) as SonarrSettings;

    getSettings().radarr = [radarrServer];
    getSettings().sonarr = [sonarrServer];

    downloadTracker.updateDownloads();
    await new Promise((resolve) => setImmediate(resolve));

    assert.deepStrictEqual(
      loggedErrors.map(({ message, metadata }) => [message, metadata]),
      [
        [
          'Unable to update Radarr download queues',
          { label: 'Download Tracker', message: radarrError.message },
        ],
        [
          'Unable to update Sonarr download queues',
          { label: 'Download Tracker', message: sonarrError.message },
        ],
      ]
    );
  });
});

afterEach(() => {
  if (loggerErrorDescriptor) {
    Object.defineProperty(logger, 'error', loggerErrorDescriptor);
  } else {
    delete (logger as unknown as { error?: unknown }).error;
  }
});
