import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee, { AndroidImportance } from '@notifee/react-native';
import { QueryClient } from '@tanstack/react-query';
import i18n from '@app/localization/i18n';
import { JOB_FINISHED_CHANNEL_ID } from '@app/services/jobFinished/jobFinished';
import { QueryKeys } from '@app/utilities/queryKeys';
import {
  FoodOutcomeRecorded,
  clearFoodOutcomeNotices,
  foodOutcomeNoticeTitle,
  parseFoodOutcomeRecorded,
  receiveFoodOutcome,
  resetFoodOutcomeNoticesForTests,
} from './foodOutcomeNotice';

// gcTime: Infinity prevents TanStack Query from scheduling real GC timers that keep Jest alive.
const makeQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, staleTime: Infinity },
    },
  });

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

// Spec 0081 (AC-13) & decision 324.8:
// parseFoodOutcomeRecorded, foodOutcomeNoticeTitle, receiveFoodOutcome,
// resetFoodOutcomeNoticesForTests, and clearFoodOutcomeNotices.
describe('parseFoodOutcomeRecorded (spec 0081, AC-13)', () => {
  it('parses a live socket message for RETURNED and NOT_RETURNED', () => {
    expect(
      parseFoodOutcomeRecorded({
        deliveryId: '1a2b3c4d-5678-90ab-cdef-111122223333',
        shortId: '1a2b3c4d',
        outcome: 'RETURNED',
      }),
    ).toEqual({
      deliveryId: '1a2b3c4d-5678-90ab-cdef-111122223333',
      shortId: '1a2b3c4d',
      outcome: 'RETURNED',
    });

    expect(
      parseFoodOutcomeRecorded({
        deliveryId: '1a2b3c4d-5678-90ab-cdef-111122223333',
        shortId: '1a2b3c4d',
        outcome: 'NOT_RETURNED',
      }),
    ).toEqual({
      deliveryId: '1a2b3c4d-5678-90ab-cdef-111122223333',
      shortId: '1a2b3c4d',
      outcome: 'NOT_RETURNED',
    });
  });

  it('parses FCM push data and drops any note, admin name, or money fields', () => {
    const parsed = parseFoodOutcomeRecorded({
      type: 'FOOD_OUTCOME_BY_DISPATCH',
      deliveryId: 'abcdef12-3456-7890-abcd-ef1234567890',
      shortId: 'abcdef12',
      outcome: 'RETURNED',
      note: 'Rider phone died after pickup',
      admin: 'Maria K.',
      adminName: 'Maria K.',
      amount: 350,
    });

    expect(parsed).toEqual({
      deliveryId: 'abcdef12-3456-7890-abcd-ef1234567890',
      shortId: 'abcdef12',
      outcome: 'RETURNED',
    });
    expect(parsed).not.toHaveProperty('note');
    expect(parsed).not.toHaveProperty('admin');
    expect(parsed).not.toHaveProperty('adminName');
    expect(parsed).not.toHaveProperty('amount');
  });

  it('falls back to the last 6 characters of deliveryId (row 376: the code on the job panel) when shortId is missing or empty', () => {
    expect(
      parseFoodOutcomeRecorded({
        deliveryId: '99887766-5544-3322-1100-aabbccddeeff',
        outcome: 'RETURNED',
      }),
    ).toEqual({
      deliveryId: '99887766-5544-3322-1100-aabbccddeeff',
      shortId: 'ddeeff',
      outcome: 'RETURNED',
    });

    expect(
      parseFoodOutcomeRecorded({
        deliveryId: '99887766-5544-3322-1100-aabbccddeeff',
        shortId: '',
        outcome: 'NOT_RETURNED',
      }),
    ).toEqual({
      deliveryId: '99887766-5544-3322-1100-aabbccddeeff',
      shortId: 'ddeeff',
      outcome: 'NOT_RETURNED',
    });
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['a plain string', 'FOOD_OUTCOME_BY_DISPATCH'],
    ['a number', 42],
    ['an empty object', {}],
    ['missing deliveryId', { shortId: '1a2b3c4d', outcome: 'RETURNED' }],
    ['empty deliveryId', { deliveryId: '', outcome: 'RETURNED' }],
    ['non-string deliveryId', { deliveryId: 12345, outcome: 'RETURNED' }],
    ['missing outcome', { deliveryId: '1a2b3c4d-0000', shortId: '1a2b3c4d' }],
    ['unknown outcome', { deliveryId: '1a2b3c4d-0000', outcome: 'DISCARDED' }],
    ['lowercase outcome', { deliveryId: '1a2b3c4d-0000', outcome: 'returned' }],
  ])(
    'returns null and never throws for malformed input: %s',
    (_label, input) => {
      expect(() => parseFoodOutcomeRecorded(input)).not.toThrow();
      expect(parseFoodOutcomeRecorded(input)).toBeNull();
    },
  );
});

describe('foodOutcomeNoticeTitle (spec 0081, AC-13 & decision 324.8)', () => {
  const returned: FoodOutcomeRecorded = {
    deliveryId: '1a2b3c4d-0000-0000-0000-000000000000',
    shortId: '1a2b3c4d',
    outcome: 'RETURNED',
  };
  const notReturned: FoodOutcomeRecorded = {
    deliveryId: '1a2b3c4d-0000-0000-0000-000000000000',
    shortId: '1a2b3c4d',
    outcome: 'NOT_RETURNED',
  };

  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('uses the exact English wording from decision 324.8 for Returned and Not returned', async () => {
    await i18n.changeLanguage('en');

    expect(foodOutcomeNoticeTitle(returned, i18n.t.bind(i18n))).toBe(
      'Dispatch recorded food returned, #1a2b3c4d',
    );
    expect(foodOutcomeNoticeTitle(notReturned, i18n.t.bind(i18n))).toBe(
      'Dispatch recorded food not returned, #1a2b3c4d',
    );
  });

  it('uses the exact Greek wording from decision 324.8 for Returned and Not returned', async () => {
    await i18n.changeLanguage('el');

    expect(foodOutcomeNoticeTitle(returned, i18n.t.bind(i18n))).toBe(
      'Η διανομή κατέγραψε επιστροφή φαγητού, #1a2b3c4d',
    );
    expect(foodOutcomeNoticeTitle(notReturned, i18n.t.bind(i18n))).toBe(
      'Η διανομή κατέγραψε μη επιστροφή φαγητού, #1a2b3c4d',
    );
  });
});

describe('receiveFoodOutcome (spec 0081, AC-13 & decision 324.8)', () => {
  const originalOS = Platform.OS;
  let queryClient: QueryClient;
  let invalidateSpy: jest.SpyInstance;

  const deliveryId = '1a2b3c4d-1111-2222-3333-444455556666';

  const liveReturned = {
    deliveryId,
    shortId: '1a2b3c4d',
    outcome: 'RETURNED',
  };
  const pushReturned = {
    type: 'FOOD_OUTCOME_BY_DISPATCH',
    deliveryId,
    shortId: '1a2b3c4d',
    outcome: 'RETURNED',
  };
  const liveNotReturned = {
    deliveryId,
    shortId: '1a2b3c4d',
    outcome: 'NOT_RETURNED',
  };
  const pushNotReturned = {
    type: 'FOOD_OUTCOME_BY_DISPATCH',
    deliveryId,
    shortId: '1a2b3c4d',
    outcome: 'NOT_RETURNED',
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    resetFoodOutcomeNoticesForTests();
    Platform.OS = 'android';
    await i18n.changeLanguage('en');
    queryClient = makeQueryClient();
    invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');
  });

  afterEach(async () => {
    invalidateSpy.mockRestore();
    queryClient.clear();
    Platform.OS = originalOS;
    resetFoodOutcomeNoticesForTests();
    await AsyncStorage.clear();
    await i18n.changeLanguage('en');
  });

  it('posts one quiet notice on the job-finished channel with no body or action buttons, and refetches cancelled jobs and Earnings', async () => {
    await receiveFoodOutcome(liveReturned, queryClient);

    // Quiet Android channel: low importance, no sound/vibration override.
    expect(notifee.createChannel).toHaveBeenCalledTimes(1);
    expect(notifee.createChannel).toHaveBeenCalledWith({
      id: JOB_FINISHED_CHANNEL_ID,
      name: 'Jobs finished by dispatch',
      importance: AndroidImportance.LOW,
    });

    // Exact notice shape: one quiet title line, no body, no action buttons asking the rider to do anything.
    expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
    const posted = (notifee.displayNotification as jest.Mock).mock.calls[0][0];
    expect(posted).toEqual({
      id: `food-outcome-${deliveryId}`,
      title: 'Dispatch recorded food returned, #1a2b3c4d',
      android: {
        channelId: 'job-finished',
        smallIcon: 'ic_notification',
        pressAction: { id: 'default' },
      },
    });
    expect(posted.body).toBeUndefined();
    expect(posted.android.actions).toBeUndefined();

    // Refetches cancelled jobs (so an open card closes) and Earnings (month + delivery detail).
    // Row 371: and the figure on the Map, since food returned pays the trip.
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: [QueryKeys.timeWorkedCurrent],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: [QueryKeys.cancelledJobs],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: [QueryKeys.earningsMonth],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: [QueryKeys.earningsDelivery],
    });
  });

  it('posts the exact Greek wording for Returned and Not returned when language is el', async () => {
    await i18n.changeLanguage('el');

    await receiveFoodOutcome(liveNotReturned, queryClient);
    expect(notifee.displayNotification).toHaveBeenLastCalledWith({
      id: `food-outcome-${deliveryId}`,
      title: 'Η διανομή κατέγραψε μη επιστροφή φαγητού, #1a2b3c4d',
      android: {
        channelId: 'job-finished',
        smallIcon: 'ic_notification',
        pressAction: { id: 'default' },
      },
    });

    await receiveFoodOutcome(liveReturned, queryClient);
    expect(notifee.displayNotification).toHaveBeenLastCalledWith({
      id: `food-outcome-${deliveryId}`,
      title: 'Η διανομή κατέγραψε επιστροφή φαγητού, #1a2b3c4d',
      android: {
        channelId: 'job-finished',
        smallIcon: 'ic_notification',
        pressAction: { id: 'default' },
      },
    });
  });

  it('never shows a note, admin name, or money amount even if present in the incoming message', async () => {
    const noisyMessage = {
      type: 'FOOD_OUTCOME_BY_DISPATCH',
      deliveryId,
      shortId: '1a2b3c4d',
      outcome: 'NOT_RETURNED',
      note: 'Secret admin note about spoiled souvlaki',
      admin: 'Nikos Papadopoulos',
      adminLabel: 'Nikos Papadopoulos',
      amount: 420,
      payCents: 420,
    };

    await receiveFoodOutcome(noisyMessage, queryClient);

    expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
    const posted = (notifee.displayNotification as jest.Mock).mock.calls[0][0];
    const serialized = JSON.stringify(posted);
    expect(posted.title).toBe('Dispatch recorded food not returned, #1a2b3c4d');
    expect(posted.body).toBeUndefined();
    expect(serialized).not.toContain('Secret admin note');
    expect(serialized).not.toContain('Nikos Papadopoulos');
    expect(serialized).not.toContain('420');
  });

  it('escapes HTML in the title on Android and skips channel creation and escaping on iOS', async () => {
    Platform.OS = 'android';
    await receiveFoodOutcome(
      {
        deliveryId: 'del-html-android',
        shortId: '<a&b>',
        outcome: 'RETURNED',
      },
      queryClient,
    );
    expect(notifee.displayNotification).toHaveBeenLastCalledWith(
      expect.objectContaining({
        title: 'Dispatch recorded food returned, #&lt;a&amp;b&gt;',
      }),
    );

    jest.clearAllMocks();
    Platform.OS = 'ios';
    await receiveFoodOutcome(
      {
        deliveryId: 'del-html-ios',
        shortId: '<a&b>',
        outcome: 'RETURNED',
      },
      queryClient,
    );
    expect(notifee.createChannel).not.toHaveBeenCalled();
    expect(notifee.displayNotification).toHaveBeenLastCalledWith(
      expect.objectContaining({
        title: 'Dispatch recorded food returned, #<a&b>',
      }),
    );
  });

  it('shows only ONCE when the same record arrives over the live connection and by push', async () => {
    await receiveFoodOutcome(liveNotReturned, queryClient);
    await receiveFoodOutcome(pushNotReturned, queryClient);

    expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
    expect(notifee.displayNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        id: `food-outcome-${deliveryId}`,
        title: 'Dispatch recorded food not returned, #1a2b3c4d',
      }),
    );
  });

  it('shows only ONCE when the live copy and the push copy race concurrently', async () => {
    await Promise.all([
      receiveFoodOutcome(liveReturned, queryClient),
      receiveFoodOutcome(pushReturned, queryClient),
    ]);

    expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
  });

  it('shows a later correction (Not returned, then Returned) using the same notification id to replace the first', async () => {
    await receiveFoodOutcome(liveNotReturned, queryClient);
    await receiveFoodOutcome(liveReturned, queryClient);

    expect(notifee.displayNotification).toHaveBeenCalledTimes(2);
    const first = (notifee.displayNotification as jest.Mock).mock.calls[0][0];
    const second = (notifee.displayNotification as jest.Mock).mock.calls[1][0];
    // Same delivery-only id so the second notice replaces the first in the shade.
    expect(first.id).toBe(`food-outcome-${deliveryId}`);
    expect(second.id).toBe(`food-outcome-${deliveryId}`);
    expect(first.title).toBe('Dispatch recorded food not returned, #1a2b3c4d');
    expect(second.title).toBe('Dispatch recorded food returned, #1a2b3c4d');
  });

  it('ignores a late Not returned after Returned was already shown (in the same session)', async () => {
    await receiveFoodOutcome(liveReturned, queryClient);
    await receiveFoodOutcome(pushNotReturned, queryClient);

    expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
    expect(notifee.displayNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Dispatch recorded food returned, #1a2b3c4d',
      }),
    );
  });

  it('ignores a late Not returned (and duplicate Returned) even after the app was closed and reopened', async () => {
    // Phone gets Returned while running.
    await receiveFoodOutcome(liveReturned, queryClient);
    expect(notifee.displayNotification).toHaveBeenCalledTimes(1);

    // Simulate Android closing and reopening the app: in-memory state clears, AsyncStorage stays.
    resetFoodOutcomeNoticesForTests();

    await receiveFoodOutcome(pushNotReturned, queryClient);
    await receiveFoodOutcome(pushReturned, queryClient);

    // Still only the original Returned notice; neither late copy overwrote or duplicated it.
    expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
  });

  it('expires the persisted Returned mark after 24 hours', async () => {
    const start = 1_700_000_000_000;
    const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(start);
    try {
      await receiveFoodOutcome(liveReturned, queryClient);
      expect(notifee.displayNotification).toHaveBeenCalledTimes(1);

      resetFoodOutcomeNoticesForTests();
      nowSpy.mockReturnValue(start + ONE_DAY_MS + 1000);

      await receiveFoodOutcome(pushReturned, queryClient);
      expect(notifee.displayNotification).toHaveBeenCalledTimes(2);
    } finally {
      nowSpy.mockRestore();
    }
  });

  it('posts separate notices for different deliveries', async () => {
    await receiveFoodOutcome(liveReturned, queryClient);
    await receiveFoodOutcome(
      {
        deliveryId: '99887766-aaaa-bbbb-cccc-ddddeeeeffff',
        shortId: '99887766',
        outcome: 'NOT_RETURNED',
      },
      queryClient,
    );

    expect(notifee.displayNotification).toHaveBeenCalledTimes(2);
    const ids = (notifee.displayNotification as jest.Mock).mock.calls.map(
      ([n]) => n.id,
    );
    expect(ids).toEqual([
      `food-outcome-${deliveryId}`,
      'food-outcome-99887766-aaaa-bbbb-cccc-ddddeeeeffff',
    ]);
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['empty object', {}],
    ['missing deliveryId', { outcome: 'RETURNED' }],
    ['unknown outcome', { deliveryId, outcome: 'KEPT_BY_RIDER' }],
  ])(
    'shows nothing, invalidates nothing, and never throws for malformed message: %s',
    async (_label, badMessage) => {
      await expect(
        receiveFoodOutcome(badMessage, queryClient),
      ).resolves.toBeUndefined();

      expect(notifee.createChannel).not.toHaveBeenCalled();
      expect(notifee.displayNotification).not.toHaveBeenCalled();
      expect(invalidateSpy).not.toHaveBeenCalled();
    },
  );

  it('still refetches queries and lets the second copy show the notice if the first display fails', async () => {
    (notifee.displayNotification as jest.Mock).mockRejectedValueOnce(
      new Error('notifee display failed'),
    );

    await expect(receiveFoodOutcome(liveReturned, queryClient)).rejects.toThrow(
      'notifee display failed',
    );

    // Refetches ran before displayNotification, so Earnings and cancelled jobs still refresh.
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: [QueryKeys.cancelledJobs],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: [QueryKeys.earningsMonth],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: [QueryKeys.earningsDelivery],
    });

    // Because display failed, the delivery was not marked shown: the push copy can show it.
    await receiveFoodOutcome(pushReturned, queryClient);
    expect(notifee.displayNotification).toHaveBeenCalledTimes(2);

    // Once shown, a further copy is suppressed.
    await receiveFoodOutcome(pushReturned, queryClient);
    expect(notifee.displayNotification).toHaveBeenCalledTimes(2);
  });

  it('still suppresses late Not returned in memory if AsyncStorage fails when saving the Returned mark', async () => {
    // AsyncStorage.setItem is already a jest.fn() from jest.setup.js; override one call only.
    (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(
      new Error('disk full'),
    );

    await expect(
      receiveFoodOutcome(liveReturned, queryClient),
    ).resolves.toBeUndefined();
    expect(notifee.displayNotification).toHaveBeenCalledTimes(1);

    await receiveFoodOutcome(pushNotReturned, queryClient);
    expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
  });
});

describe('clearFoodOutcomeNotices (spec 0081, AC-13)', () => {
  let queryClient: QueryClient;

  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    resetFoodOutcomeNoticesForTests();
    queryClient = makeQueryClient();
  });

  afterEach(async () => {
    queryClient.clear();
    resetFoodOutcomeNoticesForTests();
    await AsyncStorage.clear();
  });

  it('cancels only food-outcome- notifications and leaves other notifications alone', async () => {
    (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValue([
      { id: 'food-outcome-del-1' },
      { id: 'job-finished-del-1' },
      { id: 'food-outcome-del-2' },
      { id: 'removal-del-3' },
      { id: undefined },
    ]);

    await clearFoodOutcomeNotices();

    expect(notifee.cancelNotification).toHaveBeenCalledTimes(2);
    expect(notifee.cancelNotification).toHaveBeenCalledWith(
      'food-outcome-del-1',
    );
    expect(notifee.cancelNotification).toHaveBeenCalledWith(
      'food-outcome-del-2',
    );
    expect(notifee.cancelNotification).not.toHaveBeenCalledWith(
      'job-finished-del-1',
    );
    expect(notifee.cancelNotification).not.toHaveBeenCalledWith(
      'removal-del-3',
    );
  });

  it('clears both in-memory marks and the persisted Returned mark so another login can see notices', async () => {
    (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValue([]);
    const payload = {
      deliveryId: 'del-clear-1',
      shortId: 'del-clea',
      outcome: 'RETURNED',
    };

    await receiveFoodOutcome(payload, queryClient);
    expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
    expect(
      await AsyncStorage.getItem('foodReturnedNoticeShown'),
    ).not.toBeNull();

    await clearFoodOutcomeNotices();
    expect(await AsyncStorage.getItem('foodReturnedNoticeShown')).toBeNull();

    // Even after simulating an app restart, the old Returned mark is gone.
    resetFoodOutcomeNoticesForTests();
    await receiveFoodOutcome(payload, queryClient);
    expect(notifee.displayNotification).toHaveBeenCalledTimes(2);
  });

  it('never throws when notifee or AsyncStorage rejects', async () => {
    (notifee.getDisplayedNotifications as jest.Mock).mockRejectedValueOnce(
      new Error('shade unavailable'),
    );
    (AsyncStorage.removeItem as jest.Mock).mockRejectedValueOnce(
      new Error('storage locked'),
    );

    await expect(clearFoodOutcomeNotices()).resolves.toBeUndefined();
  });
});
