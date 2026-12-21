import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MediaType } from '@server/constants/media';
import Media from '@server/entity/Media';
import { MediaRequest } from '@server/entity/MediaRequest';
import { Notification } from '@server/lib/notifications';
import logger from '@server/logger';
import { MediaRequestSubscriber } from '@server/subscriber/MediaRequestSubscriber';

describe('MediaRequestSubscriber notifications', () => {
  it('logs failed request notification errors without waiting for them', async (t) => {
    const notificationError = new Error('notification failed');
    const media = new Media({
      id: 456,
      tmdbId: 789,
      mediaType: MediaType.MOVIE,
    });
    const entity = new MediaRequest({ id: 123, media });
    const sendNotificationMock = t.mock.method(
      MediaRequest,
      'sendNotification',
      async () => {
        throw notificationError;
      }
    );
    const loggerErrorMock = t.mock.method(logger, 'error', () => {});
    const subscriber = new MediaRequestSubscriber();

    subscriber['notifyFailedRequest'](entity, media);
    await new Promise<void>((resolve) => setImmediate(resolve));

    assert.strictEqual(sendNotificationMock.mock.callCount(), 1);
    assert.deepStrictEqual(sendNotificationMock.mock.calls[0].arguments, [
      entity,
      media,
      Notification.MEDIA_FAILED,
    ]);
    assert.deepStrictEqual(loggerErrorMock.mock.calls[0].arguments, [
      'Something went wrong sending media notification(s)',
      {
        label: 'Notifications',
        errorMessage: notificationError.message,
        requestId: entity.id,
        mediaId: media.id,
      },
    ]);
  });
});
