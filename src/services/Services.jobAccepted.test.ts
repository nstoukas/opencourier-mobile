import notifee from '@notifee/react-native';
import { services } from './service';
import * as jobAcceptedModule from './jobAccepted/jobAccepted';

jest.mock('./jobAccepted/jobAccepted', () => {
  const actual = jest.requireActual('./jobAccepted/jobAccepted');
  return {
    ...actual,
    clearJobAcceptedNotices: jest.fn(actual.clearJobAcceptedNotices),
  };
});

// Row 368: Services.logout() clears job-accepted- notifications and the shown set.
describe('Services logout clears job-accepted notices (row 368)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jobAcceptedModule.resetJobAcceptedForTests();
  });

  afterEach(() => {
    jobAcceptedModule.resetJobAcceptedForTests();
  });

  it('calls clearJobAcceptedNotices and cancels only job-accepted- notices on logout', async () => {
    (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValue([
      { id: 'job-accepted-del-1' },
      { id: 'ready-del-2' },
      { id: 'job-accepted-del-3' },
    ]);

    services.logout();
    // logout() fires clearJobAcceptedNotices without awaiting; flush microtasks to check notifee calls.
    await new Promise(resolve => setImmediate(resolve));

    expect(jobAcceptedModule.clearJobAcceptedNotices).toHaveBeenCalledTimes(1);
    expect(notifee.cancelNotification).toHaveBeenCalledWith(
      'job-accepted-del-1',
    );
    expect(notifee.cancelNotification).toHaveBeenCalledWith(
      'job-accepted-del-3',
    );
    expect(notifee.cancelNotification).not.toHaveBeenCalledWith('ready-del-2');
  });

  it('does not leave an unhandled rejection if clearJobAcceptedNotices rejects', async () => {
    (
      jobAcceptedModule.clearJobAcceptedNotices as jest.Mock
    ).mockRejectedValueOnce(new Error('clear failed'));

    expect(() => services.logout()).not.toThrow();
    await new Promise(resolve => setImmediate(resolve));
    expect(jobAcceptedModule.clearJobAcceptedNotices).toHaveBeenCalledTimes(1);
  });
});
