import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { IssueStatus, IssueType } from '@server/constants/issue';
import { MediaType } from '@server/constants/media';
import Issue from '@server/entity/Issue';
import Media from '@server/entity/Media';
import logger from '@server/logger';
import { IssueSubscriber } from '@server/subscriber/IssueSubscriber';
import type { InsertEvent, UpdateEvent } from 'typeorm';

describe('IssueSubscriber notifications', () => {
  it('handles async notification rejections in afterInsert', async (t) => {
    const error = new Error('tmdb failed');
    const subscriber = new IssueSubscriber();
    const sendNotificationStub = t.mock.method(
      subscriber,
      'sendIssueNotification' as never,
      async () => {
        throw error;
      }
    );
    const loggerErrorMock = t.mock.method(logger, 'error', () => {});

    const media = new Media({
      id: 1,
      tmdbId: 100,
      mediaType: MediaType.MOVIE,
    });
    const issue = new Issue({
      id: 10,
      media,
      issueType: IssueType.OTHER,
      status: IssueStatus.OPEN,
    });

    const event = {
      entity: issue,
    } as InsertEvent<Issue>;

    subscriber.afterInsert(event);
    await new Promise<void>((resolve) => setImmediate(resolve));

    assert.strictEqual(
      (
        sendNotificationStub as unknown as { mock: { callCount(): number } }
      ).mock.callCount(),
      1
    );
    assert.strictEqual(loggerErrorMock.mock.callCount(), 1);
    assert.deepStrictEqual(loggerErrorMock.mock.calls[0].arguments, [
      'Something went wrong in issue created subscriber',
      {
        label: 'Notifications',
        errorMessage: error.message,
        issueId: issue.id,
      },
    ]);
  });

  it('handles async notification rejections in beforeUpdate for resolved', async (t) => {
    const error = new Error('tmdb failed');
    const subscriber = new IssueSubscriber();
    const sendNotificationStub = t.mock.method(
      subscriber,
      'sendIssueNotification' as never,
      async () => {
        throw error;
      }
    );
    const loggerErrorMock = t.mock.method(logger, 'error', () => {});

    const media = new Media({
      id: 1,
      tmdbId: 100,
      mediaType: MediaType.MOVIE,
    });
    const issue = new Issue({
      id: 10,
      media,
      issueType: IssueType.OTHER,
      status: IssueStatus.RESOLVED,
    });
    const databaseEntity = new Issue({
      id: 10,
      media,
      issueType: IssueType.OTHER,
      status: IssueStatus.OPEN,
    });

    const event = {
      entity: issue,
      databaseEntity,
    } as unknown as UpdateEvent<Issue>;

    subscriber.beforeUpdate(event);
    await new Promise<void>((resolve) => setImmediate(resolve));

    assert.strictEqual(
      (
        sendNotificationStub as unknown as { mock: { callCount(): number } }
      ).mock.callCount(),
      1
    );
    assert.strictEqual(loggerErrorMock.mock.callCount(), 1);
    assert.deepStrictEqual(loggerErrorMock.mock.calls[0].arguments, [
      'Something went wrong in issue resolved subscriber',
      {
        label: 'Notifications',
        errorMessage: error.message,
        issueId: issue.id,
      },
    ]);
  });

  it('handles async notification rejections in beforeUpdate for reopened', async (t) => {
    const error = new Error('tmdb failed');
    const subscriber = new IssueSubscriber();
    const sendNotificationStub = t.mock.method(
      subscriber,
      'sendIssueNotification' as never,
      async () => {
        throw error;
      }
    );
    const loggerErrorMock = t.mock.method(logger, 'error', () => {});

    const media = new Media({
      id: 1,
      tmdbId: 100,
      mediaType: MediaType.MOVIE,
    });
    const issue = new Issue({
      id: 10,
      media,
      issueType: IssueType.OTHER,
      status: IssueStatus.OPEN,
    });
    const databaseEntity = new Issue({
      id: 10,
      media,
      issueType: IssueType.OTHER,
      status: IssueStatus.RESOLVED,
    });

    const event = {
      entity: issue,
      databaseEntity,
    } as unknown as UpdateEvent<Issue>;

    subscriber.beforeUpdate(event);
    await new Promise<void>((resolve) => setImmediate(resolve));

    assert.strictEqual(
      (
        sendNotificationStub as unknown as { mock: { callCount(): number } }
      ).mock.callCount(),
      1
    );
    assert.strictEqual(loggerErrorMock.mock.callCount(), 1);
    assert.deepStrictEqual(loggerErrorMock.mock.calls[0].arguments, [
      'Something went wrong in issue reopened subscriber',
      {
        label: 'Notifications',
        errorMessage: error.message,
        issueId: issue.id,
      },
    ]);
  });
});
