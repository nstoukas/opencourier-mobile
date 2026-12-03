import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee from '@notifee/react-native';
import { clearRiderDataOnPhone, endExpiredSession } from './session';
import {
  DispatchStopNotice,
  clearDispatchStopNotices,
  resetDispatchStopNoticesForTests,
  showDispatchStopNotice,
} from './dispatchStopNotice/dispatchStopNotice';
import { queryClient } from './queryClient';

jest.mock('./dispatchStopNotice/dispatchStopNotice', () => {
  const actual = jest.requireActual('./dispatchStopNotice/dispatchStopNotice');
  return {
    ...actual,
    clearDispatchStopNotices: jest.fn(actual.clearDispatchStopNotices),
  };
});

jest.mock('./offerPush/offerAlert', () => ({
  cancelAllOfferAlerts: jest.fn().mockResolvedValue(undefined),
}));

// Row 207: session cleanup (clearRiderDataOnPhone and endExpiredSession) clears dispatch stop notices
// and forgets shown notices, just like Services.logout().
describe('session end clears dispatch stop notices (spec 0014, row 207)', () => {
  let mockHttp: any;
  let resetQueriesSpy: jest.SpyInstance;

  const notice: DispatchStopNotice = {
    kind: 'STOPPED',
    stopId: 'stop-session-1',
    message: 'Dispatch is stopped until 17:00 (heat).',
    messageCode: 'DISPATCH_STOPPED_RIDER',
    messageParams: { reason: 'HEAT', until: '2026-07-15T14:00:00Z' },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    resetDispatchStopNoticesForTests();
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
    resetDispatchStopNoticesForTests();
    (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValue([]);
  });

  it('clearRiderDataOnPhone cancels dispatch-stop- notices and forgets shown notices', async () => {
    await showDispatchStopNotice(notice);
    expect(notifee.displayNotification).toHaveBeenCalledTimes(1);

    (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValue([
      { id: 'dispatch-stop-stop-session-1', notification: {} },
      { id: 'offer-trip-9', notification: {} },
      { id: 'dispatch-stop-stop-session-2', notification: {} },
    ]);

    await clearRiderDataOnPhone(mockHttp);
    await new Promise(resolve => setImmediate(resolve));

    expect(clearDispatchStopNotices).toHaveBeenCalledTimes(1);
    expect(notifee.cancelNotification).toHaveBeenCalledWith(
      'dispatch-stop-stop-session-1',
    );
    expect(notifee.cancelNotification).toHaveBeenCalledWith(
      'dispatch-stop-stop-session-2',
    );
    expect(notifee.cancelNotification).not.toHaveBeenCalledWith('offer-trip-9');

    // Shown set was cleared, so the same stop can be shown again.
    await showDispatchStopNotice(notice);
    expect(notifee.displayNotification).toHaveBeenCalledTimes(2);
  });

  it('endExpiredSession clears dispatch-stop- notices', async () => {
    (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValue([
      { id: 'dispatch-stop-stop-expired-1', notification: {} },
      { id: 'offer-trip-9', notification: {} },
    ]);

    await endExpiredSession(mockHttp);
    await new Promise(resolve => setImmediate(resolve));

    expect(clearDispatchStopNotices).toHaveBeenCalledTimes(1);
    expect(notifee.cancelNotification).toHaveBeenCalledWith(
      'dispatch-stop-stop-expired-1',
    );
    expect(notifee.cancelNotification).not.toHaveBeenCalledWith('offer-trip-9');
  });
});
