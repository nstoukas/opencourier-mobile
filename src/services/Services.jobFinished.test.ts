import notifee from '@notifee/react-native';
import { services } from './service';
import * as jobFinishedModule from './jobFinished/jobFinished';

jest.mock('./jobFinished/jobFinished', () => {
  const actual = jest.requireActual('./jobFinished/jobFinished');
  return {
    ...actual,
    clearJobFinishedNotices: jest.fn(actual.clearJobFinishedNotices),
  };
});

// Spec 0055 (AC-10): Services.logout() clears job-finished- notifications and the shown set.
describe('Services logout clears job-finished notices (spec 0055, AC-10)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jobFinishedModule.resetJobFinishedForTests();
  });

  afterEach(() => {
    jobFinishedModule.resetJobFinishedForTests();
  });

  it('calls clearJobFinishedNotices and cancels only job-finished- notices on logout', async () => {
    (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValue([
      { id: 'job-finished-del-1' },
      { id: 'ready-del-2' },
      { id: 'job-finished-del-3' },
    ]);

    services.logout();
    // logout() fires clearJobFinishedNotices without awaiting; flush microtasks to check notifee calls.
    await new Promise(resolve => setImmediate(resolve));

    expect(jobFinishedModule.clearJobFinishedNotices).toHaveBeenCalledTimes(1);
    expect(notifee.cancelNotification).toHaveBeenCalledWith(
      'job-finished-del-1',
    );
    expect(notifee.cancelNotification).toHaveBeenCalledWith(
      'job-finished-del-3',
    );
    expect(notifee.cancelNotification).not.toHaveBeenCalledWith('ready-del-2');
  });

  it('does not leave an unhandled rejection if clearJobFinishedNotices rejects', async () => {
    (
      jobFinishedModule.clearJobFinishedNotices as jest.Mock
    ).mockRejectedValueOnce(new Error('clear failed'));

    expect(() => services.logout()).not.toThrow();
    await new Promise(resolve => setImmediate(resolve));
    expect(jobFinishedModule.clearJobFinishedNotices).toHaveBeenCalledTimes(1);
  });
});
