import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import notificationManager, { Notification } from '.';
import type { NotificationAgent, NotificationPayload } from './agents/agent';

describe('NotificationManager', () => {
  it('calls agent.send and catches rejection safely', async () => {
    const mockSend = mock.fn(async () => {
      throw new Error('Failed to send');
    });
    const mockAgent: NotificationAgent = {
      shouldSend: () => true,
      send: mockSend,
    };

    notificationManager.registerAgents([mockAgent]);

    const payload: NotificationPayload = {
      subject: 'Test Notification',
      notifySystem: true,
      notifyAdmin: false,
    };

    assert.doesNotThrow(() => {
      notificationManager.sendNotification(
        Notification.TEST_NOTIFICATION,
        payload
      );
    });

    await new Promise((resolve) => process.nextTick(resolve));
    assert.strictEqual(mockSend.mock.callCount() > 0, true);
  });
});
