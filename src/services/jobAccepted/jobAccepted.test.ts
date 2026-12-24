import { Platform } from 'react-native';
import notifee, { AndroidImportance } from '@notifee/react-native';
import { QueryClient } from '@tanstack/react-query';
import i18n from '@app/localization/i18n';
import { QueryKeys } from '@app/utilities/queryKeys';
import {
  JOB_ACCEPTED_CHANNEL_ID,
  JobAcceptedByDispatch,
  clearJobAcceptedNotices,
  jobAcceptedNoticeText,
  parseJobAccepted,
  receiveJobAccepted,
  resetJobAcceptedForTests,
} from './jobAccepted';

// Row 368: the phone says when dispatch accepted an open offer for the rider.
const ID = 'cmy1bdo7a01adnp8ns3gpabc12';
const ACCEPTED_AT = '2026-12-24T12:00:00.000Z';
const UNTIL = '2026-12-24T12:01:00.000Z';
const live = {
  deliveryId: ID,
  shortId: 'pabc12',
  restaurantName: 'Nosh',
  acceptedAt: ACCEPTED_AT,
  handBackUntil: UNTIL,
};

describe('parseJobAccepted (row 368)', () => {
  it('reads the live message and the push data alike', () => {
    expect(parseJobAccepted(live)).toEqual(live);
    expect(
      parseJobAccepted({ type: 'JOB_ACCEPTED_BY_DISPATCH', ...live }),
    ).toEqual(live);
  });

  it('takes no hand back from null or from the empty text a push carries', () => {
    expect(
      parseJobAccepted({ ...live, handBackUntil: null })?.handBackUntil,
    ).toBeNull();
    expect(
      parseJobAccepted({ ...live, handBackUntil: '' })?.handBackUntil,
    ).toBeNull();
  });

  it('falls back to the last 6 characters of the id, and to empty text, for missing or odd fields', () => {
    expect(parseJobAccepted({ deliveryId: ID })).toEqual({
      deliveryId: ID,
      shortId: 'pabc12',
      restaurantName: '',
      acceptedAt: '',
      handBackUntil: null,
    });
    expect(
      parseJobAccepted({
        deliveryId: ID,
        shortId: 7,
        restaurantName: {},
        acceptedAt: 0,
        handBackUntil: 60,
      }),
    ).toEqual({
      deliveryId: ID,
      shortId: 'pabc12',
      restaurantName: '',
      acceptedAt: '',
      handBackUntil: null,
    });
  });

  it.each([null, undefined, 'x', 5, {}, { deliveryId: '' }, { deliveryId: 4 }])(
    'returns null for %p',
    raw => {
      expect(parseJobAccepted(raw)).toBeNull();
    },
  );
});

describe('jobAcceptedNoticeText (row 368)', () => {
  // Built from local parts, so the clock time reads the same in any time zone.
  const until = new Date(2026, 11, 24, 14, 32, 10).toISOString();
  const job: JobAcceptedByDispatch = { ...live, handBackUntil: until };
  const words = (j: JobAcceptedByDispatch) =>
    jobAcceptedNoticeText(j, i18n.t.bind(i18n));

  afterEach(async () => {
    jest.useRealTimers();
    await i18n.changeLanguage('en');
  });

  it('says which job and until what time it can be handed back, in English', async () => {
    await i18n.changeLanguage('en');
    expect(words(job)).toEqual({
      title: 'Dispatch accepted for you: Nosh · #pabc12',
      body: 'You can hand it back until 14:32:10.',
    });
  });

  it('says the same in Greek', async () => {
    await i18n.changeLanguage('el');
    expect(words(job)).toEqual({
      title: 'Ο συντονισμός αποδέχτηκε για εσάς: Nosh · #pabc12',
      body: 'Μπορείτε να την επιστρέψετε έως τις 14:32:10.',
    });
  });

  it('says the same whatever the phone clock reads', () => {
    for (const year of [2000, 2050]) {
      jest.useFakeTimers().setSystemTime(new Date(year, 0, 1));
      expect(words(job).body).toBe('You can hand it back until 14:32:10.');
    }
  });

  it.each([null, '', 'soon'])(
    'leaves the hand back line out when the time is %p',
    handBackUntil => {
      // moment warns about text it cannot read.
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
      expect(words({ ...job, handBackUntil }).body).toBeUndefined();
      warn.mockRestore();
    },
  );

  it('names just the code when there is no restaurant name', () => {
    expect(words({ ...job, restaurantName: '' }).title).toBe(
      'Dispatch accepted for you: #pabc12',
    );
  });
});

describe('receiveJobAccepted (row 368)', () => {
  const originalOS = Platform.OS;
  let queryClient: QueryClient;
  let invalidate: jest.SpyInstance;
  const display = notifee.displayNotification as jest.Mock;
  const push = { type: 'JOB_ACCEPTED_BY_DISPATCH', ...live };

  beforeEach(async () => {
    jest.clearAllMocks();
    jest.useFakeTimers().setSystemTime(Date.parse(ACCEPTED_AT) + 2000);
    resetJobAcceptedForTests();
    Platform.OS = 'android';
    await i18n.changeLanguage('en');
    queryClient = new QueryClient();
    invalidate = jest.spyOn(queryClient, 'invalidateQueries');
  });

  afterEach(() => {
    Platform.OS = originalOS;
    resetJobAcceptedForTests();
    queryClient.clear();
    jest.useRealTimers();
  });

  it('makes a channel with a sound and high importance and posts the notice', async () => {
    await receiveJobAccepted(live, queryClient);

    expect(notifee.createChannel).toHaveBeenCalledWith(
      expect.objectContaining({
        id: JOB_ACCEPTED_CHANNEL_ID,
        name: 'Orders dispatch accepted for you',
        importance: AndroidImportance.HIGH,
        sound: 'default',
      }),
    );
    expect(display).toHaveBeenCalledWith(
      expect.objectContaining({
        id: `job-accepted-${ID}`,
        title: 'Dispatch accepted for you: Nosh · #pabc12',
        body: expect.stringMatching(
          /^You can hand it back until \d\d:\d\d:\d\d\.$/,
        ),
        android: expect.objectContaining({
          channelId: JOB_ACCEPTED_CHANNEL_ID,
          importance: AndroidImportance.HIGH,
        }),
        ios: { sound: 'default' },
      }),
    );
  });

  it('refetches the new and in progress jobs', async () => {
    await receiveJobAccepted(live, queryClient);

    expect(invalidate).toHaveBeenCalledWith({
      queryKey: [QueryKeys.newOrders],
    });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: [QueryKeys.inProgressOrders],
    });
  });

  it('escapes the restaurant name on Android only', async () => {
    const odd = { ...live, restaurantName: '<b>Tom & Co</b>' };
    await receiveJobAccepted(odd, queryClient);
    expect(display.mock.calls[0][0].title).toBe(
      'Dispatch accepted for you: &lt;b&gt;Tom &amp; Co&lt;/b&gt; · #pabc12',
    );

    Platform.OS = 'ios';
    resetJobAcceptedForTests();
    await receiveJobAccepted(odd, queryClient);
    expect(display.mock.calls[1][0].title).toBe(
      'Dispatch accepted for you: <b>Tom & Co</b> · #pabc12',
    );
    expect(notifee.createChannel).toHaveBeenCalledTimes(1);
  });

  it('shows once when the live copy and the push arrive, one after the other or together', async () => {
    await receiveJobAccepted(live, queryClient);
    await receiveJobAccepted(push, queryClient);
    expect(display).toHaveBeenCalledTimes(1);

    resetJobAcceptedForTests();
    display.mockClear();
    await Promise.all([
      receiveJobAccepted(live, queryClient),
      receiveJobAccepted(push, queryClient),
    ]);
    expect(display).toHaveBeenCalledTimes(1);
  });

  it('shows again when the same order is accepted for the rider at another time', async () => {
    await receiveJobAccepted(live, queryClient);
    await receiveJobAccepted(
      { ...live, acceptedAt: '2026-12-24T12:30:00.000Z' },
      queryClient,
    );
    expect(display).toHaveBeenCalledTimes(2);
  });

  it('still refetches the jobs when the post fails, and the other copy can post it', async () => {
    display.mockRejectedValueOnce(new Error('no permission'));

    await expect(receiveJobAccepted(live, queryClient)).rejects.toThrow(
      'no permission',
    );
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: [QueryKeys.inProgressOrders],
    });

    await receiveJobAccepted(push, queryClient);
    expect(display).toHaveBeenCalledTimes(2);
  });

  it('does nothing for a payload without a delivery', async () => {
    await receiveJobAccepted({ shortId: 'pabc12' }, queryClient);
    expect(display).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('clearJobAcceptedNotices takes only its own notices down and lets an accept show again', async () => {
    await receiveJobAccepted(live, queryClient);
    (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValueOnce([
      { id: `job-accepted-${ID}` },
      { id: 'job-finished-del-1' },
      { id: undefined },
    ]);

    await clearJobAcceptedNotices();

    expect(notifee.cancelNotification).toHaveBeenCalledTimes(1);
    expect(notifee.cancelNotification).toHaveBeenCalledWith(
      `job-accepted-${ID}`,
    );
    await receiveJobAccepted(live, queryClient);
    expect(display).toHaveBeenCalledTimes(2);
  });

  it('clearJobAcceptedNotices never throws', async () => {
    jest.spyOn(console, 'log').mockImplementationOnce(() => {});
    (notifee.getDisplayedNotifications as jest.Mock).mockRejectedValueOnce(
      new Error('shade unavailable'),
    );
    await expect(clearJobAcceptedNotices()).resolves.toBeUndefined();
  });
});
