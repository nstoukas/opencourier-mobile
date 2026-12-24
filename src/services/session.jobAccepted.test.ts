import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee from '@notifee/react-native';
import { clearRiderDataOnPhone, endExpiredSession } from './session';
import {
  clearJobAcceptedNotices,
  receiveJobAccepted,
  resetJobAcceptedForTests,
} from './jobAccepted/jobAccepted';
import { queryClient } from './queryClient';

jest.mock('./jobAccepted/jobAccepted', () => {
  const actual = jest.requireActual('./jobAccepted/jobAccepted');
  return {
    ...actual,
    clearJobAcceptedNotices: jest.fn(actual.clearJobAcceptedNotices),
  };
});

jest.mock('./offerPush/offerAlert', () => ({
  cancelAllOfferAlerts: jest.fn().mockResolvedValue(undefined),
}));

// Row 368: session end / clearRiderDataOnPhone clears job-accepted- notices.
describe('session end clears job-accepted notices (row 368)', () => {
  let mockHttp: any;
  let resetQueriesSpy: jest.SpyInstance;

  beforeEach(async () => {
    jest.clearAllMocks();
    resetJobAcceptedForTests();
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
    resetJobAcceptedForTests();
  });

  it('clearRiderDataOnPhone calls clearJobAcceptedNotices, cancels job-accepted- notices, and forgets shown deliveries', async () => {
    // Record a delivery as shown so we can verify the shown set is cleared too.
    await receiveJobAccepted(
      {
        deliveryId: 'del-session-1',
        shortId: 'del-sess',
        acceptedAt: '2026-12-24T12:00:00.000Z',
      },
      queryClient,
    );
    expect(notifee.displayNotification).toHaveBeenCalledTimes(1);

    (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValue([
      { id: 'job-accepted-del-session-1' },
      { id: 'ready-del-1' },
      { id: 'job-accepted-del-session-2' },
    ]);

    await clearRiderDataOnPhone(mockHttp);

    expect(clearJobAcceptedNotices).toHaveBeenCalledTimes(1);
    expect(notifee.cancelNotification).toHaveBeenCalledWith(
      'job-accepted-del-session-1',
    );
    expect(notifee.cancelNotification).toHaveBeenCalledWith(
      'job-accepted-del-session-2',
    );
    expect(notifee.cancelNotification).not.toHaveBeenCalledWith('ready-del-1');

    // Shown set was cleared, so another login / delivery can post again.
    await receiveJobAccepted(
      {
        deliveryId: 'del-session-1',
        shortId: 'del-sess',
        acceptedAt: '2026-12-24T12:00:00.000Z',
      },
      queryClient,
    );
    expect(notifee.displayNotification).toHaveBeenCalledTimes(2);
  });

  it('endExpiredSession clears job-accepted- notices', async () => {
    (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValue([
      { id: 'job-accepted-del-expired-1' },
      { id: 'ready-del-other' },
    ]);

    await endExpiredSession(mockHttp);

    expect(clearJobAcceptedNotices).toHaveBeenCalledTimes(1);
    expect(notifee.cancelNotification).toHaveBeenCalledWith(
      'job-accepted-del-expired-1',
    );
    expect(notifee.cancelNotification).not.toHaveBeenCalledWith(
      'ready-del-other',
    );
  });
});
