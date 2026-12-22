import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee from '@notifee/react-native';
import { services } from './service';
import * as foodOutcomeModule from './foodOutcomeNotice/foodOutcomeNotice';

jest.mock('./foodOutcomeNotice/foodOutcomeNotice', () => {
  const actual = jest.requireActual('./foodOutcomeNotice/foodOutcomeNotice');
  return {
    ...actual,
    clearFoodOutcomeNotices: jest.fn(actual.clearFoodOutcomeNotices),
  };
});

// Spec 0081 (AC-13): Services.logout() clears food-outcome- notifications and stored marks.
describe('Services logout clears food-outcome notices (spec 0081, AC-13)', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    foodOutcomeModule.resetFoodOutcomeNoticesForTests();
  });

  afterEach(async () => {
    foodOutcomeModule.resetFoodOutcomeNoticesForTests();
    await AsyncStorage.clear();
  });

  it('calls clearFoodOutcomeNotices, cancels only food-outcome- notices, and removes the saved Returned mark', async () => {
    await AsyncStorage.setItem(
      'foodReturnedNoticeShown',
      JSON.stringify({ 'del-1': Date.now() }),
    );
    (notifee.getDisplayedNotifications as jest.Mock).mockResolvedValue([
      { id: 'food-outcome-del-1' },
      { id: 'ready-del-2' },
      { id: 'food-outcome-del-3' },
    ]);

    services.logout();
    // logout() fires clearFoodOutcomeNotices without awaiting; flush microtasks to check cleanup.
    await new Promise(resolve => setImmediate(resolve));

    expect(foodOutcomeModule.clearFoodOutcomeNotices).toHaveBeenCalledTimes(1);
    expect(await AsyncStorage.getItem('foodReturnedNoticeShown')).toBeNull();
    expect(notifee.cancelNotification).toHaveBeenCalledWith(
      'food-outcome-del-1',
    );
    expect(notifee.cancelNotification).toHaveBeenCalledWith(
      'food-outcome-del-3',
    );
    expect(notifee.cancelNotification).not.toHaveBeenCalledWith('ready-del-2');
  });

  it('does not leave an unhandled rejection if clearFoodOutcomeNotices rejects', async () => {
    (
      foodOutcomeModule.clearFoodOutcomeNotices as jest.Mock
    ).mockRejectedValueOnce(new Error('clear failed'));

    expect(() => services.logout()).not.toThrow();
    await new Promise(resolve => setImmediate(resolve));
    expect(foodOutcomeModule.clearFoodOutcomeNotices).toHaveBeenCalledTimes(1);
  });
});
