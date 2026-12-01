import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee from '@notifee/react-native';
import { clearRiderDataOnPhone, endExpiredSession } from './session';
import {
  clearJobFinishedNotices,
  receiveJobFinished,
  resetJobFinishedForTests,
} from './jobFinished/jobFinished';
import { queryClient } from './queryClient';

jest.mock('./jobFinished/jobFinished', () => {
  const actual = jest.requireActual('./jobFinished/jobFinished');
  return {
    ...actual,
    clearJobFinishedNotices: jest.fn(actual.clearJobFinishedNotices),
  };
});

jest.mock('./offerPush/offerAlert', () => ({
  cancelAllOfferAlerts: jest.fn().mockResolvedValue(undefined),
}));

// Spec 0055 (AC-10): session end / clearRiderDataOnPhone clears job-finished- notices.
describe('session end clears job-finished notices (spec 0055, AC-10)', () => {
  let mockHttp: any;
  let resetQueriesSpy: jest.SpyInstance;

  beforeEach(async () => {
    jest.clearAllMocks();
    resetJobFinishedForTests();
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

  afterEach(() => {
    resetQueriesSpy.mockRestore();
    resetJobFinishedForTests();
  });

  it('clearRiderDataOnPhone calls clearJobFinishedNotices, cancels job-finished- notices, and forgets shown deliveries', async () => {
    // Record a delivery as shown so we can verify the shown set is cleared too.
    await receiveJobFinished({
      deliveryId: 'del-session-1',
      shortId: 'del-sess',
      setOffline: false,
    });
    expect(notifee.displayNotification).toHaveBeenCalledTimes(1);

    (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValue([
      { id: 'job-finished-del-session-1' },
      { id: 'ready-del-1' },
      { id: 'job-finished-del-session-2' },
    ]);

    await clearRiderDataOnPhone(mockHttp);

    expect(clearJobFinishedNotices).toHaveBeenCalledTimes(1);
    expect(notifee.cancelNotification).toHaveBeenCalledWith(
      'job-finished-del-session-1',
    );
    expect(notifee.cancelNotification).toHaveBeenCalledWith(
      'job-finished-del-session-2',
    );
    expect(notifee.cancelNotification).not.toHaveBeenCalledWith('ready-del-1');

    // Shown set was cleared, so another login / delivery can post again.
    await receiveJobFinished({
      deliveryId: 'del-session-1',
      shortId: 'del-sess',
      setOffline: false,
    });
    expect(notifee.displayNotification).toHaveBeenCalledTimes(2);
  });

  it('endExpiredSession clears job-finished- notices', async () => {
    (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValue([
      { id: 'job-finished-del-expired-1' },
      { id: 'ready-del-other' },
    ]);

    await endExpiredSession(mockHttp);

    expect(clearJobFinishedNotices).toHaveBeenCalledTimes(1);
    expect(notifee.cancelNotification).toHaveBeenCalledWith(
      'job-finished-del-expired-1',
    );
    expect(notifee.cancelNotification).not.toHaveBeenCalledWith(
      'ready-del-other',
    );
  });
});
