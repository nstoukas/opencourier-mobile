import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee from '@notifee/react-native';
import { clearRiderDataOnPhone, endExpiredSession } from './session';
import {
  clearFoodOutcomeNotices,
  receiveFoodOutcome,
  resetFoodOutcomeNoticesForTests,
} from './foodOutcomeNotice/foodOutcomeNotice';
import { queryClient } from './queryClient';

jest.mock('./foodOutcomeNotice/foodOutcomeNotice', () => {
  const actual = jest.requireActual('./foodOutcomeNotice/foodOutcomeNotice');
  return {
    ...actual,
    clearFoodOutcomeNotices: jest.fn(actual.clearFoodOutcomeNotices),
  };
});

jest.mock('./offerPush/offerAlert', () => ({
  cancelAllOfferAlerts: jest.fn().mockResolvedValue(undefined),
}));

// Spec 0081 (AC-13): session end / clearRiderDataOnPhone clears food-outcome- notices and saved marks.
describe('session end clears food-outcome notices (spec 0081, AC-13)', () => {
  let mockHttp: any;
  let resetQueriesSpy: jest.SpyInstance;

  beforeEach(async () => {
    jest.clearAllMocks();
    resetFoodOutcomeNoticesForTests();
    await AsyncStorage.clear();
    mockHttp = {
      defaults: {
        headers: {
          common: {} as Record<string, string | undefined>,
        },
      },
    };
    resetQueriesSpy = jest
      .spyOn(queryClient, 'resetQueries')
      .mockImplementation(() => Promise.resolve());
  });

  afterEach(async () => {
    resetQueriesSpy.mockRestore();
    resetFoodOutcomeNoticesForTests();
    await AsyncStorage.clear();
  });

  it('clearRiderDataOnPhone clears food-outcome- notices, memory marks, and AsyncStorage marks', async () => {
    await receiveFoodOutcome(
      {
        deliveryId: 'del-session-1',
        shortId: 'del-sess',
        outcome: 'RETURNED',
      },
      queryClient,
    );
    expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
    expect(
      await AsyncStorage.getItem('foodReturnedNoticeShown'),
    ).not.toBeNull();

    (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValue([
      { id: 'food-outcome-del-session-1' },
      { id: 'ready-del-1' },
      { id: 'food-outcome-del-session-2' },
    ]);

    await clearRiderDataOnPhone(mockHttp);

    expect(clearFoodOutcomeNotices).toHaveBeenCalledTimes(1);
    expect(await AsyncStorage.getItem('foodReturnedNoticeShown')).toBeNull();
    expect(notifee.cancelNotification).toHaveBeenCalledWith(
      'food-outcome-del-session-1',
    );
    expect(notifee.cancelNotification).toHaveBeenCalledWith(
      'food-outcome-del-session-2',
    );
    expect(notifee.cancelNotification).not.toHaveBeenCalledWith('ready-del-1');

    // Both memory and disk marks are gone, so the delivery can post again on a new session.
    await receiveFoodOutcome(
      {
        deliveryId: 'del-session-1',
        shortId: 'del-sess',
        outcome: 'RETURNED',
      },
      queryClient,
    );
    expect(notifee.displayNotification).toHaveBeenCalledTimes(2);
  });

  it('endExpiredSession clears food-outcome- notices', async () => {
    (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValue([
      { id: 'food-outcome-del-expired-1' },
      { id: 'ready-del-other' },
    ]);

    await endExpiredSession(mockHttp);

    expect(clearFoodOutcomeNotices).toHaveBeenCalledTimes(1);
    expect(notifee.cancelNotification).toHaveBeenCalledWith(
      'food-outcome-del-expired-1',
    );
    expect(notifee.cancelNotification).not.toHaveBeenCalledWith(
      'ready-del-other',
    );
  });
});
