import assert from 'node:assert/strict';
import { afterEach, describe, it, mock } from 'node:test';

import notificationManager, { Notification } from '@server/lib/notifications';
import type { NotificationAgent } from '@server/lib/notifications/agents/agent';
import logger from '@server/logger';

afterEach(() => mock.restoreAll());

describe('NotificationManager rejected sends', () => {
  it('logs agent send failures without waiting for them', async () => {
    const sendError = new Error('notification delivery failed');
    let resolveLog!: () => void;
    const logged = new Promise<void>((resolve) => {
      resolveLog = resolve;
    });
    const logError = mock.method(logger, 'error', () => resolveLog());
    const agent: NotificationAgent = {
      shouldSend: () => true,
      send: () => Promise.reject(sendError),
    };

    notificationManager.registerAgents([agent]);
    const result = notificationManager.sendNotification(
      Notification.TEST_NOTIFICATION,
      {
        subject: 'Test notification',
        notifySystem: false,
        notifyAdmin: false,
      }
    );

    assert.strictEqual(result, undefined);
    await logged;

    assert.deepStrictEqual(logError.mock.calls[0].arguments, [
      'Error sending notification',
      {
        label: 'Notifications',
        type: Notification[Notification.TEST_NOTIFICATION],
        subject: 'Test notification',
        errorMessage: sendError.message,
      },
    ]);
  });
});
