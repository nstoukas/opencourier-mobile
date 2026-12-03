import notifee from '@notifee/react-native';
import { services } from './service';
import {
  DispatchStopNotice,
  resetDispatchStopNoticesForTests,
  showDispatchStopNotice,
} from './dispatchStopNotice/dispatchStopNotice';

// Row 207: logging out clears dispatch stop notices from the shade and forgets shown notices
// so the next rider on the phone starts clean.
describe('Services logout clears dispatch stop notices (spec 0014, row 207)', () => {
  const notice: DispatchStopNotice = {
    kind: 'STOPPED',
    stopId: 'stop-logout-1',
    message: 'Dispatch is stopped until 17:00 (heat).',
    messageCode: 'DISPATCH_STOPPED_RIDER',
    messageParams: { reason: 'HEAT', until: '2026-07-15T14:00:00Z' },
  };

  beforeEach(() => {
    resetDispatchStopNoticesForTests();
    jest.clearAllMocks();
  });

  afterEach(() => {
    resetDispatchStopNoticesForTests();
    (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValue([]);
  });

  it('services.logout() cancels only dispatch-stop- notifications in the shade', async () => {
    await showDispatchStopNotice(notice);
    (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValue([
      { id: 'dispatch-stop-stop-logout-1', notification: {} },
      { id: 'offer-trip-45', notification: {} },
    ]);

    services.logout();
    // clearDispatchStopNotices runs asynchronously; flush the microtask queue.
    await new Promise(resolve => setImmediate(resolve));

    expect(notifee.cancelNotification).toHaveBeenCalledWith(
      'dispatch-stop-stop-logout-1',
    );
    expect(notifee.cancelNotification).not.toHaveBeenCalledWith(
      'offer-trip-45',
    );
  });

  it('services.logout() forgets shown stop notices so the next rider sees the notice', async () => {
    await showDispatchStopNotice(notice);
    await showDispatchStopNotice(notice);
    expect(notifee.displayNotification).toHaveBeenCalledTimes(1);

    services.logout();
    await showDispatchStopNotice(notice);

    expect(notifee.displayNotification).toHaveBeenCalledTimes(2);
  });
});
