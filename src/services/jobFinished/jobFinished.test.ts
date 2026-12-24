import { Platform } from 'react-native';
import notifee, { AndroidImportance } from '@notifee/react-native';
import i18n from '@app/localization/i18n';
import {
  JOB_FINISHED_CHANNEL_ID,
  JobFinished,
  clearJobFinishedNotices,
  jobFinishedNoticeText,
  parseJobFinished,
  receiveJobFinished,
  resetJobFinishedForTests,
} from './jobFinished';

// Spec 0055 (AC-10) & review rulings (decision 182.7, quiet channel):
// parseJobFinished, jobFinishedNoticeText, receiveJobFinished, clearJobFinishedNotices.
describe('parseJobFinished (spec 0055, AC-10)', () => {
  it('parses a live socket message with boolean setOffline', () => {
    expect(
      parseJobFinished({
        deliveryId: '1a2b3c4d-5678-90ab-cdef-111122223333',
        shortId: '1a2b3c4d',
        finishedAt: '2026-12-01T18:00:00.000Z',
        setOffline: true,
      }),
    ).toEqual({
      deliveryId: '1a2b3c4d-5678-90ab-cdef-111122223333',
      shortId: '1a2b3c4d',
      finishedAt: '2026-12-01T18:00:00.000Z',
      setOffline: true,
    });

    expect(
      parseJobFinished({
        deliveryId: '1a2b3c4d-5678-90ab-cdef-111122223333',
        shortId: '1a2b3c4d',
        finishedAt: '2026-12-01T18:00:00.000Z',
        setOffline: false,
      }),
    ).toEqual({
      deliveryId: '1a2b3c4d-5678-90ab-cdef-111122223333',
      shortId: '1a2b3c4d',
      finishedAt: '2026-12-01T18:00:00.000Z',
      setOffline: false,
    });
  });

  it('parses FCM push data where setOffline is the string "true" or "false"', () => {
    expect(
      parseJobFinished({
        type: 'JOB_FINISHED_BY_DISPATCH',
        deliveryId: 'abcdef12-3456-7890-abcd-ef1234567890',
        shortId: 'abcdef12',
        finishedAt: '2026-12-01T18:05:00.000Z',
        setOffline: 'true',
      }),
    ).toEqual({
      deliveryId: 'abcdef12-3456-7890-abcd-ef1234567890',
      shortId: 'abcdef12',
      finishedAt: '2026-12-01T18:05:00.000Z',
      setOffline: true,
    });

    expect(
      parseJobFinished({
        type: 'JOB_FINISHED_BY_DISPATCH',
        deliveryId: 'abcdef12-3456-7890-abcd-ef1234567890',
        shortId: 'abcdef12',
        finishedAt: '2026-12-01T18:05:00.000Z',
        setOffline: 'false',
      }),
    ).toEqual({
      deliveryId: 'abcdef12-3456-7890-abcd-ef1234567890',
      shortId: 'abcdef12',
      finishedAt: '2026-12-01T18:05:00.000Z',
      setOffline: false,
    });
  });

  it('falls back to the last 6 characters of deliveryId (row 376: the code on the job panel) when shortId is missing or empty', () => {
    const missing = parseJobFinished({
      deliveryId: '99887766-5544-3322-1100-aabbccddeeff',
      setOffline: false,
    });
    expect(missing).toEqual({
      deliveryId: '99887766-5544-3322-1100-aabbccddeeff',
      shortId: 'ddeeff',
      finishedAt: '',
      setOffline: false,
    });

    const empty = parseJobFinished({
      deliveryId: '99887766-5544-3322-1100-aabbccddeeff',
      shortId: '',
      setOffline: 'false',
    });
    expect(empty?.shortId).toBe('ddeeff');
  });

  it('returns null when deliveryId is missing, empty, or the input is not an object', () => {
    expect(parseJobFinished(null)).toBeNull();
    expect(parseJobFinished(undefined)).toBeNull();
    expect(parseJobFinished('not-an-object')).toBeNull();
    expect(parseJobFinished({})).toBeNull();
    expect(parseJobFinished({ deliveryId: '' })).toBeNull();
    expect(parseJobFinished({ deliveryId: 12345 })).toBeNull();
  });

  it('treats missing or non-true setOffline values as false', () => {
    expect(parseJobFinished({ deliveryId: 'del-12345678' })?.setOffline).toBe(
      false,
    );
    expect(
      parseJobFinished({ deliveryId: 'del-12345678', setOffline: 'yes' })
        ?.setOffline,
    ).toBe(false);
    expect(
      parseJobFinished({ deliveryId: 'del-12345678', setOffline: 1 })
        ?.setOffline,
    ).toBe(false);
  });
});

describe('jobFinishedNoticeText (spec 0055, AC-10 & decision 182.7)', () => {
  const baseFinished: JobFinished = {
    deliveryId: '1a2b3c4d-0000-0000-0000-000000000000',
    shortId: '1a2b3c4d',
    finishedAt: '2026-12-01T18:00:00.000Z',
    setOffline: false,
  };

  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('formats English without the Offline line when setOffline is false', async () => {
    await i18n.changeLanguage('en');
    const text = jobFinishedNoticeText(baseFinished, i18n.t.bind(i18n));

    expect(text).toEqual({
      title: 'Dispatch marked #1a2b3c4d delivered.',
      body: undefined,
    });
  });

  it('formats English with the Offline line when setOffline is true', async () => {
    await i18n.changeLanguage('en');
    const text = jobFinishedNoticeText(
      { ...baseFinished, setOffline: true },
      i18n.t.bind(i18n),
    );

    expect(text).toEqual({
      title: 'Dispatch marked #1a2b3c4d delivered.',
      body: "You're Offline.",
    });
  });

  it('formats Greek without the Offline line using Συντονισμός (decision 182.7)', async () => {
    await i18n.changeLanguage('el');
    const text = jobFinishedNoticeText(baseFinished, i18n.t.bind(i18n));

    expect(text).toEqual({
      title: 'Ο συντονισμός σημείωσε την #1a2b3c4d ως παραδομένη.',
      body: undefined,
    });
  });

  it('formats Greek with the Offline line when setOffline is true (decision 182.7)', async () => {
    await i18n.changeLanguage('el');
    const text = jobFinishedNoticeText(
      { ...baseFinished, setOffline: true },
      i18n.t.bind(i18n),
    );

    expect(text).toEqual({
      title: 'Ο συντονισμός σημείωσε την #1a2b3c4d ως παραδομένη.',
      body: 'Είσαι εκτός σύνδεσης.',
    });
  });
});

describe('receiveJobFinished (spec 0055, AC-10 & quiet channel ruling)', () => {
  const originalOS = Platform.OS;

  const livePayload = {
    deliveryId: '1a2b3c4d-1111-2222-3333-444455556666',
    shortId: '1a2b3c4d',
    finishedAt: '2026-12-01T18:00:00.000Z',
    setOffline: true,
  };

  const pushPayload = {
    type: 'JOB_FINISHED_BY_DISPATCH',
    deliveryId: '1a2b3c4d-1111-2222-3333-444455556666',
    shortId: '1a2b3c4d',
    finishedAt: '2026-12-01T18:00:00.000Z',
    setOffline: 'true',
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    resetJobFinishedForTests();
    Platform.OS = 'android';
    await i18n.changeLanguage('en');
  });

  afterEach(async () => {
    Platform.OS = originalOS;
    resetJobFinishedForTests();
    await i18n.changeLanguage('en');
  });

  it('creates the job-finished channel with AndroidImportance.LOW and posts the notice', async () => {
    await receiveJobFinished(livePayload);

    expect(notifee.createChannel).toHaveBeenCalledTimes(1);
    expect(notifee.createChannel).toHaveBeenCalledWith({
      id: JOB_FINISHED_CHANNEL_ID,
      name: 'Jobs finished by dispatch',
      importance: AndroidImportance.LOW,
    });

    expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
    expect(notifee.displayNotification).toHaveBeenCalledWith({
      id: `job-finished-${livePayload.deliveryId}`,
      title: 'Dispatch marked #1a2b3c4d delivered.',
      body: "You're Offline.",
      android: {
        channelId: 'job-finished',
        smallIcon: 'ic_notification',
        pressAction: { id: 'default' },
      },
    });
  });

  it('omits body when setOffline is false and uses Greek channel and wording when language is el', async () => {
    await i18n.changeLanguage('el');

    await receiveJobFinished({ ...livePayload, setOffline: false });

    expect(notifee.createChannel).toHaveBeenCalledWith({
      id: 'job-finished',
      name: 'Παραγγελίες που ολοκλήρωσε ο συντονισμός',
      importance: AndroidImportance.LOW,
    });
    expect(notifee.displayNotification).toHaveBeenCalledWith({
      id: `job-finished-${livePayload.deliveryId}`,
      title: 'Ο συντονισμός σημείωσε την #1a2b3c4d ως παραδομένη.',
      body: undefined,
      android: {
        channelId: 'job-finished',
        smallIcon: 'ic_notification',
        pressAction: { id: 'default' },
      },
    });
  });

  it('escapes HTML in title on Android, and skips channel creation and escaping on iOS', async () => {
    Platform.OS = 'android';
    await receiveJobFinished({
      ...livePayload,
      deliveryId: 'del-html-android',
      shortId: '<a&b>',
    });
    expect(notifee.displayNotification).toHaveBeenLastCalledWith(
      expect.objectContaining({
        title: 'Dispatch marked #&lt;a&amp;b&gt; delivered.',
      }),
    );

    jest.clearAllMocks();
    Platform.OS = 'ios';
    await receiveJobFinished({
      ...livePayload,
      deliveryId: 'del-html-ios',
      shortId: '<a&b>',
    });
    expect(notifee.createChannel).not.toHaveBeenCalled();
    expect(notifee.displayNotification).toHaveBeenLastCalledWith(
      expect.objectContaining({
        title: 'Dispatch marked #<a&b> delivered.',
        body: "You're Offline.",
      }),
    );
  });

  it('posts only ONE notification when both the live copy and the push copy arrive', async () => {
    await receiveJobFinished(livePayload);
    await receiveJobFinished(pushPayload);

    expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
    expect(notifee.displayNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        id: `job-finished-${livePayload.deliveryId}`,
        android: expect.objectContaining({ channelId: 'job-finished' }),
      }),
    );
  });

  it('posts only ONE notification when the live copy and push copy race concurrently', async () => {
    await Promise.all([
      receiveJobFinished(livePayload),
      receiveJobFinished(pushPayload),
    ]);

    expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
  });

  it('lets the other copy try and succeed when the first post fails', async () => {
    (notifee.displayNotification as jest.Mock).mockRejectedValueOnce(
      new Error('notifee display failed'),
    );

    // First copy fails and rejects so the caller can log it.
    await expect(receiveJobFinished(livePayload)).rejects.toThrow(
      'notifee display failed',
    );

    // The mark was released on failure, so the push copy can now post.
    await receiveJobFinished(pushPayload);
    expect(notifee.displayNotification).toHaveBeenCalledTimes(2);

    // Once posted, a further duplicate is ignored.
    await receiveJobFinished(pushPayload);
    expect(notifee.displayNotification).toHaveBeenCalledTimes(2);
  });

  it('posts a separate notification for a different delivery', async () => {
    await receiveJobFinished(livePayload);
    await receiveJobFinished({
      deliveryId: '99887766-aaaa-bbbb-cccc-ddddeeeeffff',
      shortId: '99887766',
      finishedAt: '2026-12-01T18:10:00.000Z',
      setOffline: false,
    });

    expect(notifee.displayNotification).toHaveBeenCalledTimes(2);
    const ids = (notifee.displayNotification as jest.Mock).mock.calls.map(
      ([n]) => n.id,
    );
    expect(ids).toEqual([
      `job-finished-${livePayload.deliveryId}`,
      'job-finished-99887766-aaaa-bbbb-cccc-ddddeeeeffff',
    ]);
  });

  it('does nothing for malformed payloads without a deliveryId', async () => {
    await receiveJobFinished(null);
    await receiveJobFinished({ deliveryId: '' });

    expect(notifee.createChannel).not.toHaveBeenCalled();
    expect(notifee.displayNotification).not.toHaveBeenCalled();
  });
});

describe('clearJobFinishedNotices (spec 0055, AC-10)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetJobFinishedForTests();
  });

  it('cancels only notifications whose id starts with job-finished-', async () => {
    (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValue([
      { id: 'job-finished-del-1' },
      { id: 'edited-del-1' },
      { id: 'job-finished-del-2' },
      { id: 'removal-del-3' },
      { id: undefined },
    ]);

    await clearJobFinishedNotices();

    expect(notifee.cancelNotification).toHaveBeenCalledTimes(2);
    expect(notifee.cancelNotification).toHaveBeenCalledWith(
      'job-finished-del-1',
    );
    expect(notifee.cancelNotification).toHaveBeenCalledWith(
      'job-finished-del-2',
    );
  });

  it('clears the in-memory shown set so a delivery can post again after logout', async () => {
    (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValue([]);
    const payload = {
      deliveryId: 'del-again-1',
      shortId: 'del-agai',
      setOffline: false,
    };

    await receiveJobFinished(payload);
    expect(notifee.displayNotification).toHaveBeenCalledTimes(1);

    await clearJobFinishedNotices();

    await receiveJobFinished(payload);
    expect(notifee.displayNotification).toHaveBeenCalledTimes(2);
  });

  it('never throws even when notifee rejects', async () => {
    (notifee.getDisplayedNotifications as jest.Mock).mockRejectedValueOnce(
      new Error('shade unavailable'),
    );

    await expect(clearJobFinishedNotices()).resolves.toBeUndefined();
  });
});
