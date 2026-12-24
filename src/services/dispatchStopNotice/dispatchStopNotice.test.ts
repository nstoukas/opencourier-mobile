import { Platform } from 'react-native';
import notifee, {
  AndroidImportance,
  AndroidVisibility,
} from '@notifee/react-native';
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import i18n from '@app/localization/i18n';
import enTranslations from '@app/localization/en/translations';
import elTranslations from '@app/localization/el/translations';
import { whenText } from '@app/localization/serverText';
import { setAppLocale } from '@app/utilities/locale';
import { QueryKeys } from '@app/utilities/queryKeys';
import { dispatchStopSentence } from '@app/utilities/dispatchStopSentence';
import {
  DISPATCH_STOP_CHANNEL_ID,
  DispatchStopNotice,
  clearDispatchStopNotices,
  dispatchStopNoticeText,
  parseDispatchStopNotice,
  receiveDispatchStopNotice,
  resetDispatchStopNoticesForTests,
  showDispatchStopNotice,
} from './dispatchStopNotice';

// Row 207 (spec 0014 follow-up): a dispatch stop or restart reaches riders over the live connection
// and by push. The phone refetches dispatchState for the Home banner and posts one notice per stop
// and kind on its own high-importance Android channel, in the rider's language.
describe('dispatchStopNotice (spec 0014, row 207)', () => {
  const originalOS = Platform.OS;
  let queryClient: QueryClient;
  let invalidateSpy: jest.SpyInstance;
  let nowSpy: jest.SpyInstance;

  // Live socket copy: JSON object with real params object and nulls on restart.
  const liveStopped = {
    kind: 'STOPPED' as const,
    stopId: 'stop-1',
    message: 'Dispatch is stopped until 17:00 (heat).',
    messageCode: 'DISPATCH_STOPPED_RIDER',
    messageParams: {
      reason: 'HEAT',
      until: '2026-07-15T14:00:00Z',
    },
    sentAt: '2026-07-15T10:00:00Z',
  };

  const liveRestarted = {
    kind: 'RESTARTED' as const,
    stopId: 'stop-1',
    message: null,
    messageCode: null,
    messageParams: null,
    sentAt: '2026-07-15T14:00:00Z',
  };

  // Push copy: FCM data-only payload where every value is a string ('' for none, JSON text for params).
  const pushStopped = {
    type: 'DISPATCH_STOP_CHANGED',
    kind: 'STOPPED',
    stopId: 'stop-1',
    message: 'Dispatch is stopped until 17:00 (heat).',
    messageCode: 'DISPATCH_STOPPED_RIDER',
    messageParams: JSON.stringify({
      reason: 'HEAT',
      until: '2026-07-15T14:00:00Z',
    }),
    sentAt: '2026-07-15T10:00:00Z',
  };

  const pushRestarted = {
    type: 'DISPATCH_STOP_CHANGED',
    kind: 'RESTARTED',
    stopId: 'stop-1',
    message: '',
    messageCode: '',
    messageParams: '',
    sentAt: '2026-07-15T14:00:00Z',
  };

  const stoppedNotice = (
    overrides: Partial<DispatchStopNotice> = {},
  ): DispatchStopNotice => ({
    kind: 'STOPPED',
    stopId: 'stop-1',
    message: 'Dispatch is stopped until 17:00 (heat).',
    messageCode: 'DISPATCH_STOPPED_RIDER',
    messageParams: {
      reason: 'HEAT',
      until: '2026-07-15T14:00:00Z',
    },
    ...overrides,
  });

  const restartedNotice = (
    overrides: Partial<DispatchStopNotice> = {},
  ): DispatchStopNotice => ({
    kind: 'RESTARTED',
    stopId: 'stop-1',
    message: '',
    messageCode: null,
    messageParams: {},
    ...overrides,
  });

  const lastPosted = () => {
    const calls = (notifee.displayNotification as jest.Mock).mock.calls;
    return calls[calls.length - 1][0];
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    resetDispatchStopNoticesForTests();
    // Reset any queued Once mocks and start each test with an empty notification tray.
    (notifee.getDisplayedNotifications as jest.Mock)
      .mockReset()
      .mockResolvedValue([]);
    Platform.OS = 'android';
    await i18n.changeLanguage('en');
    setAppLocale('en');
    // Fix "today" on Athens time (UTC+3 in July) so "until 17:00" is deterministic.
    nowSpy = jest
      .spyOn(Date, 'now')
      .mockReturnValue(Date.parse('2026-07-15T10:00:00Z'));
    // gcTime: Infinity prevents a stray React Query timer from keeping Jest open.
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { gcTime: Infinity },
        mutations: { gcTime: Infinity },
      },
    });
    invalidateSpy = jest
      .spyOn(queryClient, 'invalidateQueries')
      .mockImplementation(() => Promise.resolve());
  });

  afterEach(async () => {
    nowSpy.mockRestore();
    Platform.OS = originalOS;
    resetDispatchStopNoticesForTests();
    queryClient.clear();
    await i18n.changeLanguage('en');
    setAppLocale('en');
  });

  describe('translations exist in both languages', () => {
    it('defines dispatch_stopped_title, dispatch_restarted_title, dispatch_stop_channel and short notice body keys in en and el', async () => {
      expect(enTranslations.dispatch_stopped_title).toBeTruthy();
      expect(enTranslations.dispatch_restarted_title).toBeTruthy();
      expect(enTranslations.dispatch_stop_channel).toBeTruthy();
      expect(enTranslations.dispatch_stopped_notice_until).toBeTruthy();
      expect(enTranslations.dispatch_stopped_notice_open).toBeTruthy();

      expect(elTranslations.dispatch_stopped_title).toBeTruthy();
      expect(elTranslations.dispatch_restarted_title).toBeTruthy();
      expect(elTranslations.dispatch_stop_channel).toBeTruthy();
      expect(elTranslations.dispatch_stopped_notice_until).toBeTruthy();
      expect(elTranslations.dispatch_stopped_notice_open).toBeTruthy();

      await i18n.changeLanguage('en');
      expect(i18n.t('translations:dispatch_stopped_title')).toBe(
        enTranslations.dispatch_stopped_title,
      );
      expect(i18n.t('translations:dispatch_restarted_title')).toBe(
        enTranslations.dispatch_restarted_title,
      );
      expect(
        i18n.t('translations:dispatch_stopped_notice_until', {
          until: '17:00',
          reason: 'heat',
        }),
      ).toBe('Until 17:00 (heat)');
      expect(
        i18n.t('translations:dispatch_stopped_notice_open', {
          reason: 'heat',
        }),
      ).toBe('Until restarted (heat)');

      await i18n.changeLanguage('el');
      expect(i18n.t('translations:dispatch_stopped_title')).toBe(
        elTranslations.dispatch_stopped_title,
      );
      expect(i18n.t('translations:dispatch_restarted_title')).toBe(
        elTranslations.dispatch_restarted_title,
      );
      expect(
        i18n.t('translations:dispatch_stopped_notice_until', {
          until: '17:00',
          reason: 'καύσωνας',
        }),
      ).toBe('Έως 17:00 (καύσωνας)');
      expect(
        i18n.t('translations:dispatch_stopped_notice_open', {
          reason: 'καύσωνας',
        }),
      ).toBe('Έως την επανέναρξη (καύσωνας)');
    });
  });

  describe('parseDispatchStopNotice', () => {
    it('reads a live STOPPED object and a live RESTARTED object with nulls', () => {
      expect(parseDispatchStopNotice(liveStopped)).toEqual({
        kind: 'STOPPED',
        stopId: 'stop-1',
        message: 'Dispatch is stopped until 17:00 (heat).',
        messageCode: 'DISPATCH_STOPPED_RIDER',
        messageParams: {
          reason: 'HEAT',
          until: '2026-07-15T14:00:00Z',
        },
      });

      expect(parseDispatchStopNotice(liveRestarted)).toEqual({
        kind: 'RESTARTED',
        stopId: 'stop-1',
        message: '',
        messageCode: null,
        messageParams: {},
      });
    });

    it('reads push data where every field is a string ("" for none, JSON text for messageParams)', () => {
      expect(parseDispatchStopNotice(pushStopped)).toEqual({
        kind: 'STOPPED',
        stopId: 'stop-1',
        message: 'Dispatch is stopped until 17:00 (heat).',
        messageCode: 'DISPATCH_STOPPED_RIDER',
        messageParams: {
          reason: 'HEAT',
          until: '2026-07-15T14:00:00Z',
        },
      });

      expect(parseDispatchStopNotice(pushRestarted)).toEqual({
        kind: 'RESTARTED',
        stopId: 'stop-1',
        message: '',
        messageCode: null,
        messageParams: {},
      });
    });

    it.each([
      ['invalid JSON', '{not valid json'],
      ['JSON null', 'null'],
      ['JSON number', '42'],
      ['JSON string', '"heat"'],
      ['empty string', ''],
      ['number value', 123],
    ])('reads bad messageParams (%s) as {}', (_label, badParams) => {
      const parsed = parseDispatchStopNotice({
        ...pushStopped,
        messageParams: badParams,
      });

      expect(parsed).not.toBeNull();
      expect(parsed?.messageParams).toEqual({});
    });

    it.each([
      ['null', null],
      ['undefined', undefined],
      ['a string', 'DISPATCH_STOP_CHANGED'],
      ['a number', 123],
      ['missing kind', { stopId: 'stop-1' }],
      ['unknown kind', { kind: 'PAUSED', stopId: 'stop-1' }],
      ['lowercase kind', { kind: 'stopped', stopId: 'stop-1' }],
      ['missing stopId', { kind: 'STOPPED' }],
      ['empty stopId', { kind: 'STOPPED', stopId: '' }],
      ['non-string stopId', { kind: 'STOPPED', stopId: 99 }],
    ])('returns null for unreadable input: %s', (_label, bad) => {
      expect(parseDispatchStopNotice(bad)).toBeNull();
    });
  });

  describe('dispatchStopNoticeText (both languages)', () => {
    const t = i18n.t.bind(i18n) as (
      key: string,
      options?: Record<string, unknown>,
    ) => string;

    it('in English: STOPPED uses dispatch_stopped_title and the short body; RESTARTED uses dispatch_restarted_title and no body', async () => {
      await i18n.changeLanguage('en');

      const stop = stoppedNotice();
      expect(dispatchStopNoticeText(stop, t)).toEqual({
        title: 'Dispatch stopped',
        body: 'Until 17:00 (heat)',
      });
      // Unlike the Home banner (dispatchStopSentence), the notification body stays short.
      expect(dispatchStopNoticeText(stop, t).body).not.toBe(
        dispatchStopSentence(stop),
      );

      expect(dispatchStopNoticeText(restartedNotice(), t)).toEqual({
        title: 'Dispatch restarted',
      });
      expect(dispatchStopNoticeText(restartedNotice(), t).body).toBeUndefined();
    });

    it('in Greek: STOPPED uses Greek title and short Greek body from messageCode/messageParams; RESTARTED uses Greek title and no body', async () => {
      await i18n.changeLanguage('el');

      const stop = stoppedNotice();
      expect(dispatchStopNoticeText(stop, t)).toEqual({
        title: 'Παύση διανομών',
        body: 'Έως 17:00 (καύσωνας)',
      });
      expect(dispatchStopNoticeText(stop, t).body).not.toBe(
        dispatchStopSentence(stop),
      );

      const openStop = stoppedNotice({
        message: 'Dispatch is stopped until the co-op restarts it (storm).',
        messageCode: 'DISPATCH_STOPPED_RIDER_OPEN',
        messageParams: { reason: 'STORM' },
      });
      expect(dispatchStopNoticeText(openStop, t)).toEqual({
        title: 'Παύση διανομών',
        body: 'Έως την επανέναρξη (καταιγίδα)',
      });

      expect(dispatchStopNoticeText(restartedNotice(), t)).toEqual({
        title: 'Επανέναρξη διανομών',
      });
      expect(dispatchStopNoticeText(restartedNotice(), t).body).toBeUndefined();
    });

    it.each([
      ['HEAT', 'heat', 'καύσωνας'],
      ['STORM', 'storm', 'καταιγίδα'],
      ['OTHER', 'other reasons', 'άλλοι λόγοι'],
    ])(
      'translates reason %s in both languages for timed and open-ended stops',
      async (reasonCode, expectedEn, expectedEl) => {
        const timed = stoppedNotice({
          messageCode: 'DISPATCH_STOPPED_RIDER',
          messageParams: {
            reason: reasonCode,
            until: '2026-07-15T14:00:00Z',
          },
        });
        const open = stoppedNotice({
          messageCode: 'DISPATCH_STOPPED_RIDER_OPEN',
          messageParams: { reason: reasonCode },
        });

        await i18n.changeLanguage('en');
        expect(dispatchStopNoticeText(timed, t)).toEqual({
          title: 'Dispatch stopped',
          body: `Until 17:00 (${expectedEn})`,
        });
        expect(dispatchStopNoticeText(open, t)).toEqual({
          title: 'Dispatch stopped',
          body: `Until restarted (${expectedEn})`,
        });

        await i18n.changeLanguage('el');
        expect(dispatchStopNoticeText(timed, t)).toEqual({
          title: 'Παύση διανομών',
          body: `Έως 17:00 (${expectedEl})`,
        });
        expect(dispatchStopNoticeText(open, t)).toEqual({
          title: 'Παύση διανομών',
          body: `Έως την επανέναρξη (${expectedEl})`,
        });
      },
    );

    it('uses Europe/Athens time and names the day via whenText when until is tomorrow or a later date', async () => {
      // 2026-07-16T06:00:00Z is 09:00 tomorrow in Athens (UTC+3).
      const tomorrowStop = stoppedNotice({
        messageParams: {
          reason: 'STORM',
          until: '2026-07-16T06:00:00Z',
        },
      });

      await i18n.changeLanguage('en');
      setAppLocale('en');
      expect(dispatchStopNoticeText(tomorrowStop, t).body).toBe(
        'Until 09:00 tomorrow (storm)',
      );

      await i18n.changeLanguage('el');
      setAppLocale('el');
      expect(dispatchStopNoticeText(tomorrowStop, t).body).toBe(
        'Έως 09:00 αύριο (καταιγίδα)',
      );

      // Crossing midnight on Athens time while still the same UTC day:
      // 20:30Z = 23:30 Athens (July 15), 22:00Z = 01:00 Athens (July 16 -> tomorrow).
      nowSpy.mockReturnValue(Date.parse('2026-07-15T20:30:00Z'));
      const pastMidnightAthens = stoppedNotice({
        messageParams: {
          reason: 'HEAT',
          until: '2026-07-15T22:00:00Z',
        },
      });
      await i18n.changeLanguage('en');
      setAppLocale('en');
      expect(dispatchStopNoticeText(pastMidnightAthens, t).body).toBe(
        'Until 01:00 tomorrow (heat)',
      );
      await i18n.changeLanguage('el');
      setAppLocale('el');
      expect(dispatchStopNoticeText(pastMidnightAthens, t).body).toBe(
        'Έως 01:00 αύριο (καύσωνας)',
      );

      // A later date (3 days ahead) delegates day wording to whenText.
      nowSpy.mockReturnValue(Date.parse('2026-07-15T10:00:00Z'));
      const laterIso = '2026-07-18T06:00:00Z';
      const laterMs = Date.parse(laterIso);
      const laterStop = stoppedNotice({
        messageParams: {
          reason: 'OTHER',
          until: laterIso,
        },
      });
      await i18n.changeLanguage('en');
      setAppLocale('en');
      expect(dispatchStopNoticeText(laterStop, t).body).toBe(
        `Until ${whenText(laterMs, 'en')} (other reasons)`,
      );
      expect(dispatchStopNoticeText(laterStop, t).body).toContain('09:00 on');

      await i18n.changeLanguage('el');
      setAppLocale('el');
      expect(dispatchStopNoticeText(laterStop, t).body).toBe(
        `Έως ${whenText(laterMs, 'el')} (άλλοι λόγοι)`,
      );
      expect(dispatchStopNoticeText(laterStop, t).body).toContain('09:00 στις');

      // Winter time in Europe/Athens is UTC+2 (15:00Z = 17:00 Athens, not 18:00).
      nowSpy.mockReturnValue(Date.parse('2026-01-15T10:00:00Z'));
      const winterStop = stoppedNotice({
        messageParams: {
          reason: 'STORM',
          until: '2026-01-15T15:00:00Z',
        },
      });
      await i18n.changeLanguage('en');
      setAppLocale('en');
      expect(dispatchStopNoticeText(winterStop, t).body).toBe(
        'Until 17:00 (storm)',
      );
    });

    it('falls back to dispatchStopSentence when messageCode is another known code or null', async () => {
      // Another known server notice code (not the two rider codes): renders that code's whole sentence.
      const otherKnownCode = stoppedNotice({
        message: 'Delivery is stopped until 17:00 (heat).',
        messageCode: 'DISPATCH_STOPPED_RESTAURANT',
        messageParams: {
          reason: 'HEAT',
          until: '2026-07-15T14:00:00Z',
        },
      });
      await i18n.changeLanguage('en');
      expect(dispatchStopNoticeText(otherKnownCode, t)).toEqual({
        title: 'Dispatch stopped',
        body: 'Delivery is stopped until 17:00 (heat).',
      });
      expect(dispatchStopNoticeText(otherKnownCode, t).body).toBe(
        dispatchStopSentence(otherKnownCode),
      );

      await i18n.changeLanguage('el');
      expect(dispatchStopNoticeText(otherKnownCode, t)).toEqual({
        title: 'Παύση διανομών',
        body: 'Οι διανομές έχουν σταματήσει έως τις 17:00 (καύσωνας).',
      });
      expect(dispatchStopNoticeText(otherKnownCode, t).body).toBe(
        dispatchStopSentence(otherKnownCode),
      );

      // null messageCode: falls back to the server's English message even when the app is in Greek.
      const noCode = stoppedNotice({
        message: 'Dispatch is stopped by the co-op.',
        messageCode: null,
        messageParams: {
          reason: 'HEAT',
          until: '2026-07-15T14:00:00Z',
        },
      });
      expect(dispatchStopNoticeText(noCode, t)).toEqual({
        title: 'Παύση διανομών',
        body: 'Dispatch is stopped by the co-op.',
      });
    });

    it.each([
      [
        'missing reason on timed stop',
        'DISPATCH_STOPPED_RIDER',
        { until: '2026-07-15T14:00:00Z' },
      ],
      [
        'empty reason on timed stop',
        'DISPATCH_STOPPED_RIDER',
        { reason: '', until: '2026-07-15T14:00:00Z' },
      ],
      [
        'non-string reason on timed stop',
        'DISPATCH_STOPPED_RIDER',
        { reason: 42, until: '2026-07-15T14:00:00Z' },
      ],
      ['missing reason on open stop', 'DISPATCH_STOPPED_RIDER_OPEN', {}],
      [
        'empty reason on open stop',
        'DISPATCH_STOPPED_RIDER_OPEN',
        { reason: '' },
      ],
      [
        'missing until on timed stop',
        'DISPATCH_STOPPED_RIDER',
        { reason: 'HEAT' },
      ],
      [
        'empty until on timed stop',
        'DISPATCH_STOPPED_RIDER',
        { reason: 'HEAT', until: '' },
      ],
      [
        'non-string until on timed stop',
        'DISPATCH_STOPPED_RIDER',
        { reason: 'HEAT', until: 1784124000000 },
      ],
      [
        'invalid date string for until on timed stop',
        'DISPATCH_STOPPED_RIDER',
        { reason: 'HEAT', until: 'not-a-date' },
      ],
    ])(
      'falls back to the whole server sentence on %s',
      async (_label, messageCode, messageParams) => {
        const stop = stoppedNotice({
          messageCode,
          messageParams,
        });

        await i18n.changeLanguage('en');
        const enResult = dispatchStopNoticeText(stop, t);
        expect(enResult).toEqual({
          title: 'Dispatch stopped',
          body: dispatchStopSentence(stop),
        });
        // Must use the whole sentence fallback ("Dispatch is stopped ..."), never the short "Until ..." body.
        expect(enResult.body).toMatch(/^Dispatch is stopped /);

        await i18n.changeLanguage('el');
        const elResult = dispatchStopNoticeText(stop, t);
        expect(elResult).toEqual({
          title: 'Παύση διανομών',
          body: dispatchStopSentence(stop),
        });
        expect(elResult.body).toMatch(/^Οι διανομές έχουν σταματήσει /);
      },
    );

    it('falls back to the English message when the app has no text for messageCode (even in Greek)', async () => {
      await i18n.changeLanguage('el');

      const stop = stoppedNotice({
        message: 'Dispatch is stopped for an unknown reason.',
        messageCode: 'UNKNOWN_SERVER_NOTICE_CODE',
      });
      expect(dispatchStopNoticeText(stop, t)).toEqual({
        title: 'Παύση διανομών',
        body: 'Dispatch is stopped for an unknown reason.',
      });
    });

    it('omits body on STOPPED when there is neither a known code nor a fallback message', () => {
      const stop = stoppedNotice({
        message: '',
        messageCode: null,
        messageParams: {},
      });
      expect(dispatchStopNoticeText(stop, t)).toEqual({
        title: 'Dispatch stopped',
        body: undefined,
      });
    });

    it('keeps RESTARTED title-only with no body even if message or code fields are populated', async () => {
      const restartedWithExtras = restartedNotice({
        message: 'Dispatch has restarted.',
        messageCode: 'DISPATCH_STOPPED_RIDER',
        messageParams: {
          reason: 'HEAT',
          until: '2026-07-15T14:00:00Z',
        },
      });

      await i18n.changeLanguage('en');
      expect(dispatchStopNoticeText(restartedWithExtras, t)).toEqual({
        title: 'Dispatch restarted',
      });
      expect(
        dispatchStopNoticeText(restartedWithExtras, t).body,
      ).toBeUndefined();

      await i18n.changeLanguage('el');
      expect(dispatchStopNoticeText(restartedWithExtras, t)).toEqual({
        title: 'Επανέναρξη διανομών',
      });
      expect(
        dispatchStopNoticeText(restartedWithExtras, t).body,
      ).toBeUndefined();
    });
  });

  describe('showDispatchStopNotice', () => {
    it('creates Android channel dispatch-stop (HIGH, sound default) and posts with id dispatch-stop-<stopId>', async () => {
      await showDispatchStopNotice(stoppedNotice());

      expect(notifee.createChannel).toHaveBeenCalledTimes(1);
      expect(notifee.createChannel).toHaveBeenCalledWith({
        id: DISPATCH_STOP_CHANNEL_ID,
        name: 'Dispatch stops',
        importance: AndroidImportance.HIGH,
        visibility: AndroidVisibility.PUBLIC,
        sound: 'default',
      });

      expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
      expect(lastPosted()).toEqual({
        id: 'dispatch-stop-stop-1',
        title: 'Dispatch stopped',
        body: 'Until 17:00 (heat)',
        android: {
          channelId: 'dispatch-stop',
          smallIcon: 'ic_notification',
          importance: AndroidImportance.HIGH,
          pressAction: { id: 'default' },
        },
        ios: { sound: 'default' },
        data: { kind: 'STOPPED' },
      });
    });

    it('uses Greek channel name, title and body when app language is el', async () => {
      await i18n.changeLanguage('el');

      await showDispatchStopNotice(stoppedNotice());

      expect(notifee.createChannel).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'dispatch-stop',
          name: 'Παύσεις διανομών',
          importance: AndroidImportance.HIGH,
          sound: 'default',
        }),
      );
      expect(lastPosted()).toEqual(
        expect.objectContaining({
          id: 'dispatch-stop-stop-1',
          title: 'Παύση διανομών',
          body: 'Έως 17:00 (καύσωνας)',
        }),
      );
    });

    it('HTML-escapes the body on Android and leaves it plain (skipping channel creation) on iOS', async () => {
      Platform.OS = 'android';
      await showDispatchStopNotice(
        stoppedNotice({
          stopId: 'stop-html-android',
          message: '<b>Heat & storm</b>',
          messageCode: null,
        }),
      );
      expect(lastPosted().body).toBe('&lt;b&gt;Heat &amp; storm&lt;/b&gt;');

      jest.clearAllMocks();
      Platform.OS = 'ios';
      await showDispatchStopNotice(
        stoppedNotice({
          stopId: 'stop-html-ios',
          message: '<b>Heat & storm</b>',
          messageCode: null,
        }),
      );
      expect(notifee.createChannel).not.toHaveBeenCalled();
      expect(lastPosted().body).toBe('<b>Heat & storm</b>');
      expect(lastPosted().ios).toEqual({ sound: 'default' });
    });

    it('dedupes the same stopId and kind (sequential and concurrent)', async () => {
      await showDispatchStopNotice(stoppedNotice());
      await showDispatchStopNotice(stoppedNotice());
      expect(notifee.displayNotification).toHaveBeenCalledTimes(1);

      await Promise.all([
        showDispatchStopNotice(stoppedNotice({ stopId: 'stop-race' })),
        showDispatchStopNotice(stoppedNotice({ stopId: 'stop-race' })),
      ]);
      expect(notifee.displayNotification).toHaveBeenCalledTimes(2);
    });

    it('posts both STOPPED and RESTARTED for the same stop using the same notification id (restart replaces stop)', async () => {
      await showDispatchStopNotice(stoppedNotice({ stopId: 'stop-42' }));
      await showDispatchStopNotice(restartedNotice({ stopId: 'stop-42' }));

      expect(notifee.displayNotification).toHaveBeenCalledTimes(2);
      const [firstCall, secondCall] = (notifee.displayNotification as jest.Mock)
        .mock.calls;
      expect(firstCall[0].id).toBe('dispatch-stop-stop-42');
      expect(firstCall[0].title).toBe('Dispatch stopped');
      expect(firstCall[0].body).toBe('Until 17:00 (heat)');
      expect(firstCall[0].data).toEqual({ kind: 'STOPPED' });

      expect(secondCall[0].id).toBe('dispatch-stop-stop-42');
      expect(secondCall[0].title).toBe('Dispatch restarted');
      expect(secondCall[0].body).toBeUndefined();
      expect(secondCall[0].data).toEqual({ kind: 'RESTARTED' });
    });

    it('skips posting after a process restart when the tray already holds the same stop and kind', async () => {
      await showDispatchStopNotice(stoppedNotice({ stopId: 'stop-1' }));
      expect(notifee.displayNotification).toHaveBeenCalledTimes(1);

      // Simulate Android ending the app's process: in-memory set is empty, tray still holds the notice.
      resetDispatchStopNoticesForTests();
      (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValueOnce([
        {
          id: 'dispatch-stop-stop-1',
          notification: { data: { kind: 'STOPPED' } },
        },
      ]);

      await showDispatchStopNotice(stoppedNotice({ stopId: 'stop-1' }));
      expect(notifee.displayNotification).toHaveBeenCalledTimes(1);

      // Same check for RESTARTED surviving a process restart.
      await showDispatchStopNotice(restartedNotice({ stopId: 'stop-2' }));
      expect(notifee.displayNotification).toHaveBeenCalledTimes(2);
      expect(lastPosted().data).toEqual({ kind: 'RESTARTED' });

      resetDispatchStopNoticesForTests();
      (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValueOnce([
        {
          id: 'dispatch-stop-stop-2',
          notification: { data: { kind: 'RESTARTED' } },
        },
      ]);

      await showDispatchStopNotice(restartedNotice({ stopId: 'stop-2' }));
      expect(notifee.displayNotification).toHaveBeenCalledTimes(2);
    });

    it('treats a tray read error as empty and still posts the notice', async () => {
      (notifee.getDisplayedNotifications as jest.Mock).mockRejectedValueOnce(
        new Error('tray unavailable'),
      );

      await showDispatchStopNotice(stoppedNotice({ stopId: 'stop-tray-err' }));

      expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
      expect(lastPosted()).toEqual(
        expect.objectContaining({
          id: 'dispatch-stop-stop-tray-err',
          data: { kind: 'STOPPED' },
        }),
      );
    });

    it('does not block when the tray holds a different stop or an entry without a kind', async () => {
      (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValueOnce([
        {
          id: 'dispatch-stop-other-stop',
          notification: { data: { kind: 'STOPPED' } },
        },
        {
          id: 'dispatch-stop-other-restarted',
          notification: { data: { kind: 'RESTARTED' } },
        },
        { id: 'split-del-1', notification: {} },
      ]);

      await showDispatchStopNotice(stoppedNotice({ stopId: 'stop-1' }));
      expect(notifee.displayNotification).toHaveBeenCalledTimes(1);

      // Same stop id in the tray, but no data.kind: counts as unknown and posts.
      resetDispatchStopNoticesForTests();
      (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValueOnce([
        { id: 'dispatch-stop-stop-2', notification: {} },
      ]);

      await showDispatchStopNotice(stoppedNotice({ stopId: 'stop-2' }));
      expect(notifee.displayNotification).toHaveBeenCalledTimes(2);
    });

    it('drops a late STOPPED when that stop already showed RESTARTED in memory', async () => {
      await showDispatchStopNotice(restartedNotice({ stopId: 'stop-ooo' }));
      expect(notifee.displayNotification).toHaveBeenCalledTimes(1);

      // Out-of-order STOPPED for the same stop is ignored (even with an empty tray).
      await showDispatchStopNotice(stoppedNotice({ stopId: 'stop-ooo' }));
      expect(notifee.displayNotification).toHaveBeenCalledTimes(1);

      // A different stop's STOPPED is not affected.
      await showDispatchStopNotice(stoppedNotice({ stopId: 'stop-other' }));
      expect(notifee.displayNotification).toHaveBeenCalledTimes(2);
    });

    it('drops a late STOPPED after a process restart when the tray holds that stop as RESTARTED', async () => {
      // Simulate a fresh process whose tray already shows RESTARTED for stop-ooo.
      resetDispatchStopNoticesForTests();
      (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValueOnce([
        {
          id: 'dispatch-stop-stop-ooo',
          notification: { data: { kind: 'RESTARTED' } },
        },
      ]);

      await showDispatchStopNotice(stoppedNotice({ stopId: 'stop-ooo' }));

      expect(notifee.createChannel).not.toHaveBeenCalled();
      expect(notifee.displayNotification).not.toHaveBeenCalled();
    });

    it('still posts RESTARTED after a process restart when the tray holds that stop as STOPPED', async () => {
      resetDispatchStopNoticesForTests();
      (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValueOnce([
        {
          id: 'dispatch-stop-stop-1',
          notification: { data: { kind: 'STOPPED' } },
        },
      ]);

      await showDispatchStopNotice(restartedNotice({ stopId: 'stop-1' }));

      expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
      expect(lastPosted()).toEqual(
        expect.objectContaining({
          id: 'dispatch-stop-stop-1',
          title: 'Dispatch restarted',
          body: undefined,
          data: { kind: 'RESTARTED' },
        }),
      );
    });

    it('releases the dedupe mark on failure so a later copy can try again and succeed', async () => {
      (notifee.displayNotification as jest.Mock).mockRejectedValueOnce(
        new Error('notifee display failed'),
      );

      await expect(showDispatchStopNotice(stoppedNotice())).rejects.toThrow(
        'notifee display failed',
      );

      // A later copy (e.g. push after live failed) can now post.
      await showDispatchStopNotice(stoppedNotice());
      expect(notifee.displayNotification).toHaveBeenCalledTimes(2);

      // Once posted, a third copy is deduped.
      await showDispatchStopNotice(stoppedNotice());
      expect(notifee.displayNotification).toHaveBeenCalledTimes(2);
    });
  });

  describe('receiveDispatchStopNotice', () => {
    it('marks QueryKeys.dispatchState stale BEFORE posting the notice', async () => {
      const order: string[] = [];
      invalidateSpy.mockImplementation(({ queryKey }: any) => {
        order.push(`invalidate:${queryKey[0]}`);
        return Promise.resolve();
      });
      (notifee.displayNotification as jest.Mock).mockImplementationOnce(() => {
        order.push('notice');
        return Promise.resolve();
      });

      await receiveDispatchStopNotice(liveStopped, queryClient);

      expect(order).toEqual([
        `invalidate:${QueryKeys.dispatchState}`,
        'notice',
      ]);
    });

    it('still marks QueryKeys.dispatchState stale even when posting the notification fails', async () => {
      (notifee.displayNotification as jest.Mock).mockRejectedValueOnce(
        new Error('shade error'),
      );

      await expect(
        receiveDispatchStopNotice(liveStopped, queryClient),
      ).rejects.toThrow('shade error');

      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.dispatchState],
      });
    });

    it('posts once when live copy and push copy arrive for the same stop, invalidating dispatchState each time', async () => {
      await receiveDispatchStopNotice(liveStopped, queryClient);
      await receiveDispatchStopNotice(pushStopped, queryClient);

      expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
      expect(invalidateSpy).toHaveBeenCalledTimes(2);
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.dispatchState],
      });
    });

    it('handles a push RESTARTED after a live STOPPED, replacing the notice in the shade', async () => {
      await receiveDispatchStopNotice(liveStopped, queryClient);
      await receiveDispatchStopNotice(pushRestarted, queryClient);

      expect(notifee.displayNotification).toHaveBeenCalledTimes(2);
      expect(lastPosted()).toEqual(
        expect.objectContaining({
          id: 'dispatch-stop-stop-1',
          title: 'Dispatch restarted',
          body: undefined,
          data: { kind: 'RESTARTED' },
        }),
      );
    });

    it('drops a late push STOPPED after a live RESTARTED while still invalidating dispatchState', async () => {
      await receiveDispatchStopNotice(liveRestarted, queryClient);
      await receiveDispatchStopNotice(pushStopped, queryClient);

      expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
      expect(invalidateSpy).toHaveBeenCalledTimes(2);
    });

    it('ignores unreadable messages without invalidating or posting', async () => {
      await receiveDispatchStopNotice(null, queryClient);
      await receiveDispatchStopNotice(
        { kind: 'STOPPED', stopId: '' },
        queryClient,
      );
      await receiveDispatchStopNotice(
        { kind: 'OTHER', stopId: 'stop-1' },
        queryClient,
      );

      expect(invalidateSpy).not.toHaveBeenCalled();
      expect(notifee.displayNotification).not.toHaveBeenCalled();
    });
  });

  describe('clearDispatchStopNotices', () => {
    it('cancels only displayed notifications whose id starts with dispatch-stop-', async () => {
      (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValueOnce([
        { id: 'dispatch-stop-stop-1', notification: {} },
        { id: 'split-del-1', notification: {} },
        { id: 'dispatch-stop-stop-2', notification: {} },
        { id: 'offer-trip-9', notification: {} },
        { notification: {} },
      ]);

      clearDispatchStopNotices();
      await new Promise(resolve => setImmediate(resolve));

      expect(notifee.cancelNotification).toHaveBeenCalledTimes(2);
      expect(notifee.cancelNotification).toHaveBeenCalledWith(
        'dispatch-stop-stop-1',
      );
      expect(notifee.cancelNotification).toHaveBeenCalledWith(
        'dispatch-stop-stop-2',
      );
    });

    it('forgets shown notices so the same stop can be shown again to the next rider', async () => {
      await showDispatchStopNotice(stoppedNotice());
      expect(notifee.displayNotification).toHaveBeenCalledTimes(1);

      clearDispatchStopNotices();
      await showDispatchStopNotice(stoppedNotice());

      expect(notifee.displayNotification).toHaveBeenCalledTimes(2);
    });

    it('never throws when notifee cannot list displayed notifications', async () => {
      const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
      (notifee.getDisplayedNotifications as jest.Mock).mockRejectedValueOnce(
        new Error('notifee unavailable'),
      );

      expect(() => clearDispatchStopNotices()).not.toThrow();
      await new Promise(resolve => setImmediate(resolve));

      expect(notifee.cancelNotification).not.toHaveBeenCalled();
      logSpy.mockRestore();
    });
  });

  // Row 263: an admin may add their own words to a stop. The backend sends them as `messageParams.reasonText`
  // (an object live, JSON text in the push). The notice's short body keeps "Until 17:00 (heat)" and gains the
  // words after a colon (review ruling), shown as written; with none it is exactly as before.
  describe('a written reason (row 263)', () => {
    const t = i18n.t.bind(i18n) as (
      key: string,
      options?: Record<string, unknown>,
    ) => string;

    const withReason = (
      reasonText: unknown,
      overrides: Partial<DispatchStopNotice> = {},
    ): DispatchStopNotice =>
      stoppedNotice({
        message:
          'Dispatch is stopped until 17:00 (other reasons): Road closed at the port',
        messageParams: {
          reason: 'OTHER',
          until: '2026-07-15T14:00:00Z',
          reasonText,
        },
        ...overrides,
      });

    it('adds the words after the short body with a colon, in English and in Greek', async () => {
      const notice = withReason('Road closed at the port');

      expect(dispatchStopNoticeText(notice, t)).toEqual({
        title: 'Dispatch stopped',
        body: 'Until 17:00 (other reasons): Road closed at the port',
      });

      await i18n.changeLanguage('el');
      setAppLocale('el');
      expect(dispatchStopNoticeText(notice, t)).toEqual({
        title: elTranslations.dispatch_stopped_title,
        body: 'Έως 17:00 (άλλοι λόγοι): Road closed at the port',
      });
    });

    it("adds the words to an open ended stop's short body too, in both languages", async () => {
      const notice = stoppedNotice({
        messageCode: 'DISPATCH_STOPPED_RIDER_OPEN',
        message:
          'Dispatch is stopped until the co-op restarts it (storm): Fallen trees',
        messageParams: { reason: 'STORM', reasonText: 'Fallen trees' },
      });

      expect(dispatchStopNoticeText(notice, t).body).toBe(
        'Until restarted (storm): Fallen trees',
      );
      await i18n.changeLanguage('el');
      expect(dispatchStopNoticeText(notice, t).body).toBe(
        'Έως την επανέναρξη (καταιγίδα): Fallen trees',
      );
    });

    it.each([
      ['left out', undefined],
      ['null', null],
      ['empty', ''],
      ['spaces only', '   '],
      ['not a string', 7],
    ])(
      'with no written reason (%s) the short body is exactly as before, in both languages',
      async (_label, reasonText) => {
        const notice = withReason(reasonText);

        expect(dispatchStopNoticeText(notice, t).body).toBe(
          'Until 17:00 (other reasons)',
        );
        await i18n.changeLanguage('el');
        expect(dispatchStopNoticeText(notice, t).body).toBe(
          'Έως 17:00 (άλλοι λόγοι)',
        );
      },
    );

    it('shows the words as written, trimmed only: never translated or read as a template', async () => {
      const written =
        'Δρόμος κλειστός: see {{until}} $t(server.enum.dispatchStopReason.HEAT)';
      const notice = withReason(`  ${written} `);

      expect(dispatchStopNoticeText(notice, t).body).toBe(
        `Until 17:00 (other reasons): ${written}`,
      );
      await i18n.changeLanguage('el');
      expect(dispatchStopNoticeText(notice, t).body).toBe(
        `Έως 17:00 (άλλοι λόγοι): ${written}`,
      );
    });

    it('with no short body (no reason code sent) the whole sentence shows the words once', async () => {
      const notice = stoppedNotice({
        message:
          'Dispatch is stopped until 17:00 (other reasons): Road closed at the port',
        messageParams: {
          until: '2026-07-15T14:00:00Z',
          reasonText: 'Road closed at the port',
        },
      });

      const body = dispatchStopNoticeText(notice, t).body ?? '';
      expect(body).toBe(dispatchStopSentence(notice));
      expect(body.endsWith(': Road closed at the port')).toBe(true);
      expect(body.match(/Road closed at the port/g)).toHaveLength(1);
    });

    it('with a code the app has no text for, shows the server English as sent, the words once, even in Greek', async () => {
      await i18n.changeLanguage('el');
      const notice = withReason('Road closed at the port', {
        messageCode: 'DISPATCH_STOPPED_SOME_FUTURE_CODE',
        message: 'Dispatch is stopped (a new code): Road closed at the port',
      });

      expect(dispatchStopNoticeText(notice, t).body).toBe(
        'Dispatch is stopped (a new code): Road closed at the port',
      );
    });

    it('a live message and a push both post the words in the notification (the paths the app uses)', async () => {
      // Live connection: params as an object.
      await receiveDispatchStopNotice(
        {
          ...liveStopped,
          stopId: 'stop-live-reason',
          messageParams: {
            reason: 'OTHER',
            until: '2026-07-15T14:00:00Z',
            reasonText: 'Road closed at the port',
          },
        },
        queryClient,
      );
      expect(lastPosted().body).toBe(
        'Until 17:00 (other reasons): Road closed at the port',
      );

      // Push: every value a string, params as JSON text, as the backend's sendDispatchStopNotice sends it.
      await i18n.changeLanguage('el');
      setAppLocale('el');
      await receiveDispatchStopNotice(
        {
          ...pushStopped,
          stopId: 'stop-push-reason',
          messageParams: JSON.stringify({
            reason: 'OTHER',
            until: '2026-07-15T14:00:00Z',
            reasonText: 'Δρόμος κλειστός στο λιμάνι',
          }),
        },
        queryClient,
      );
      expect(lastPosted().body).toBe(
        'Έως 17:00 (άλλοι λόγοι): Δρόμος κλειστός στο λιμάνι',
      );
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.dispatchState],
      });
    });

    it('escapes the written words for Android (which reads the body as HTML) and leaves them plain on iOS', async () => {
      Platform.OS = 'android';
      await showDispatchStopNotice(
        withReason('<b>Port</b> & bridge', { stopId: 'stop-reason-android' }),
      );
      expect(lastPosted().body).toBe(
        'Until 17:00 (other reasons): &lt;b&gt;Port&lt;/b&gt; &amp; bridge',
      );

      Platform.OS = 'ios';
      await showDispatchStopNotice(
        withReason('<b>Port</b> & bridge', { stopId: 'stop-reason-ios' }),
      );
      expect(lastPosted().body).toBe(
        'Until 17:00 (other reasons): <b>Port</b> & bridge',
      );
    });
  });

  // Row 270: run against the real QueryClient.invalidateQueries (without stubbing it) so a missing
  // invalidation call fails here even when the notice itself posts.
  describe('immediate cache refetch through real QueryClient (row 270)', () => {
    let realQueryClient: QueryClient;
    let unsubscribers: Array<() => void>;

    const flush = async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    };

    beforeEach(() => {
      unsubscribers = [];
      // gcTime: Infinity prevents a stray React Query timer from keeping Jest open.
      realQueryClient = new QueryClient({
        defaultOptions: {
          queries: { retry: false, gcTime: Infinity },
        },
      });
    });

    afterEach(() => {
      unsubscribers.forEach(unsubscribe => unsubscribe());
      realQueryClient.clear();
    });

    const mountObserver = <T>(
      queryKey: readonly unknown[],
      queryFn: () => Promise<T>,
      enabled: boolean = true,
    ) => {
      // QueryObserver is React Query's non-React subscriber, equivalent to a mounted useQuery.
      const observer = new QueryObserver<T>(realQueryClient, {
        queryKey,
        queryFn,
        enabled,
      });
      const unsubscribe = observer.subscribe(() => {});
      unsubscribers.push(unsubscribe);
      return observer;
    };

    it('live STOPPED and RESTARTED immediately refetch an active dispatchState query without touching other queries', async () => {
      const dispatchFetch = jest
        .fn()
        .mockResolvedValueOnce({ current: null, next: null })
        .mockResolvedValueOnce({ current: { reason: 'HEAT' }, next: null })
        .mockResolvedValueOnce({ current: null, next: null });
      const otherFetch = jest.fn().mockResolvedValue({ id: 'courier-1' });

      const dispatchObserver = mountObserver(
        [QueryKeys.dispatchState],
        dispatchFetch,
      );
      mountObserver([QueryKeys.user], otherFetch);
      await flush();

      expect(dispatchFetch).toHaveBeenCalledTimes(1);
      expect(otherFetch).toHaveBeenCalledTimes(1);
      expect(dispatchObserver.getCurrentResult().data).toEqual({
        current: null,
        next: null,
      });

      await receiveDispatchStopNotice(liveStopped, realQueryClient);
      await flush();

      expect(dispatchFetch).toHaveBeenCalledTimes(2);
      expect(otherFetch).toHaveBeenCalledTimes(1);
      expect(dispatchObserver.getCurrentResult().data).toEqual({
        current: { reason: 'HEAT' },
        next: null,
      });

      await receiveDispatchStopNotice(liveRestarted, realQueryClient);
      await flush();

      expect(dispatchFetch).toHaveBeenCalledTimes(3);
      expect(otherFetch).toHaveBeenCalledTimes(1);
      expect(dispatchObserver.getCurrentResult().data).toEqual({
        current: null,
        next: null,
      });
    });

    it('push STOPPED and RESTARTED immediately refetch an active dispatchState query', async () => {
      const dispatchFetch = jest
        .fn()
        .mockResolvedValueOnce({ current: null, next: null })
        .mockResolvedValueOnce({ current: { reason: 'HEAT' }, next: null })
        .mockResolvedValueOnce({ current: null, next: null });

      const dispatchObserver = mountObserver(
        [QueryKeys.dispatchState],
        dispatchFetch,
      );
      await flush();
      expect(dispatchFetch).toHaveBeenCalledTimes(1);

      await receiveDispatchStopNotice(pushStopped, realQueryClient);
      await flush();
      expect(dispatchFetch).toHaveBeenCalledTimes(2);
      expect(dispatchObserver.getCurrentResult().data).toEqual({
        current: { reason: 'HEAT' },
        next: null,
      });

      await receiveDispatchStopNotice(pushRestarted, realQueryClient);
      await flush();
      expect(dispatchFetch).toHaveBeenCalledTimes(3);
      expect(dispatchObserver.getCurrentResult().data).toEqual({
        current: null,
        next: null,
      });
    });

    it('still refetches dispatchState immediately when posting the notification fails', async () => {
      const dispatchFetch = jest
        .fn()
        .mockResolvedValueOnce({ current: null, next: null })
        .mockResolvedValueOnce({ current: { reason: 'STORM' }, next: null });

      const dispatchObserver = mountObserver(
        [QueryKeys.dispatchState],
        dispatchFetch,
      );
      await flush();

      (notifee.displayNotification as jest.Mock).mockRejectedValueOnce(
        new Error('notifee down'),
      );

      await expect(
        receiveDispatchStopNotice(liveStopped, realQueryClient),
      ).rejects.toThrow('notifee down');
      await flush();

      expect(dispatchFetch).toHaveBeenCalledTimes(2);
      expect(dispatchObserver.getCurrentResult().data).toEqual({
        current: { reason: 'STORM' },
        next: null,
      });
    });

    it('does not fetch when only a disabled reader observer (enabled: false) is mounted', async () => {
      const readerFetch = jest
        .fn()
        .mockResolvedValue({ current: { reason: 'HEAT' }, next: null });

      mountObserver([QueryKeys.dispatchState], readerFetch, false);
      await flush();

      await receiveDispatchStopNotice(liveStopped, realQueryClient);
      await flush();

      expect(readerFetch).not.toHaveBeenCalled();
    });

    it('does not trigger a real refetch for an unreadable payload', async () => {
      const dispatchFetch = jest
        .fn()
        .mockResolvedValue({ current: null, next: null });

      mountObserver([QueryKeys.dispatchState], dispatchFetch);
      await flush();
      expect(dispatchFetch).toHaveBeenCalledTimes(1);

      await receiveDispatchStopNotice(null, realQueryClient);
      await receiveDispatchStopNotice(
        { kind: 'UNKNOWN', stopId: 'stop-1' },
        realQueryClient,
      );
      await flush();

      expect(dispatchFetch).toHaveBeenCalledTimes(1);
    });
  });
});
