import type { PlexLibraryItem, PlexMetadata } from '@server/api/plexapi';
import type { MediaIds } from '@server/lib/scanners/baseScanner';
import { plexFullScanner } from '@server/lib/scanners/plex';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

describe('Plex scanner', () => {
  it('logs errors from fire-and-forget HAMA movie processing', async () => {
    const metadata = {
      ratingKey: 'hama-movie',
      title: 'HAMA Movie',
      Children: {
        size: 1,
        Metadata: [{ ratingKey: 'hama-season' }],
      },
    } as unknown as PlexMetadata;
    const plexItem: PlexLibraryItem = {
      ratingKey: 'hama-movie',
      title: 'HAMA Movie',
      guid: 'hama://anidb-123',
      type: 'show',
      addedAt: 1,
      updatedAt: 1,
      Media: [],
    };
    const logEntries: {
      message: string;
      level?: 'info' | 'error' | 'debug' | 'warn';
      context?: Record<string, unknown>;
    }[] = [];
    const keys = ['plexClient', 'getMediaIds', 'log'] as const;
    const originalDescriptors = new Map(
      keys.map((key) => [
        key,
        Object.getOwnPropertyDescriptor(plexFullScanner, key),
      ])
    );

    Object.defineProperty(plexFullScanner, 'plexClient', {
      configurable: true,
      value: {
        getMetadata: async () => metadata,
        getChildrenMetadata: async () => {
          throw new Error('child metadata failed');
        },
      },
    });
    Object.defineProperty(plexFullScanner, 'getMediaIds', {
      configurable: true,
      value: async (): Promise<MediaIds> => ({ tmdbId: 123, isHama: true }),
    });
    Object.defineProperty(plexFullScanner, 'log', {
      configurable: true,
      value: (
        message: string,
        level?: 'info' | 'error' | 'debug' | 'warn',
        context?: Record<string, unknown>
      ) => {
        logEntries.push({ message, level, context });
      },
    });

    try {
      const processPlexShow = (
        plexFullScanner as unknown as {
          processPlexShow: (item: PlexLibraryItem) => Promise<void>;
        }
      ).processPlexShow;

      await processPlexShow.call(plexFullScanner, plexItem);
      await new Promise<void>((resolve) => setImmediate(resolve));

      assert.deepEqual(logEntries, [
        {
          message: 'Failed to process Plex media',
          level: 'error',
          context: {
            errorMessage: 'child metadata failed',
            title: 'HAMA Movie',
          },
        },
      ]);
    } finally {
      for (const key of keys) {
        const descriptor = originalDescriptors.get(key);
        if (descriptor) {
          Object.defineProperty(plexFullScanner, key, descriptor);
        } else {
          Reflect.deleteProperty(plexFullScanner, key);
        }
      }
    }
  });
});
