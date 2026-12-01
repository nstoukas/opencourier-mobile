import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FirebaseMessagingTypes } from '@react-native-firebase/messaging';
import { queryClient } from '@app/services/queryClient';
import { receiveJobFinished } from '@app/services/jobFinished/jobFinished';
import { onRemoteMessage } from './pushHandlers';
import { showOfferAlert } from './offerAlert';

jest.mock('@app/services/jobFinished/jobFinished', () => ({
  receiveJobFinished: jest.fn(() => Promise.resolve()),
}));

jest.mock('@app/navigation/navigationRef', () => ({
  isHomeInFront: jest.fn(() => Promise.resolve(false)),
}));

jest.mock('./offerAlert', () => ({
  cancelOfferAlert: jest.fn(),
  showOfferAlert: jest.fn(),
  ACCEPT_ACTION: 'accept',
  DECLINE_ACTION: 'decline',
}));

// Spec 0055 (AC-10): JOB_FINISHED_BY_DISPATCH push shows the notice only when logged in.
describe('onRemoteMessage JOB_FINISHED_BY_DISPATCH (spec 0055, AC-10)', () => {
  const pushData = {
    type: 'JOB_FINISHED_BY_DISPATCH',
    deliveryId: '1a2b3c4d-1111-2222-3333-444455556666',
    shortId: '1a2b3c4d',
    finishedAt: '2026-12-01T18:00:00.000Z',
    setOffline: 'true',
  };

  const push = (data: Record<string, string>) =>
    ({ data } as unknown as FirebaseMessagingTypes.RemoteMessage);

  let invalidateSpy: jest.SpyInstance;

  beforeEach(async () => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    queryClient.clear();
    await AsyncStorage.clear();
    await AsyncStorage.setItem('token', 'courier-valid-token');
    invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');
  });

  afterEach(() => {
    invalidateSpy.mockRestore();
    queryClient.clear();
    jest.useRealTimers();
  });

  it('when logged in (token stored), forwards push data to receiveJobFinished in background', async () => {
    await onRemoteMessage(push(pushData), 'background');

    expect(receiveJobFinished).toHaveBeenCalledTimes(1);
    expect(receiveJobFinished).toHaveBeenCalledWith(pushData);
    expect(showOfferAlert).not.toHaveBeenCalled();
    expect(invalidateSpy).not.toHaveBeenCalled();
  });

  it('when logged in, forwards push data to receiveJobFinished in foreground too', async () => {
    const foregroundData = { ...pushData, setOffline: 'false' };
    await onRemoteMessage(push(foregroundData), 'foreground');

    expect(receiveJobFinished).toHaveBeenCalledTimes(1);
    expect(receiveJobFinished).toHaveBeenCalledWith(foregroundData);
    expect(showOfferAlert).not.toHaveBeenCalled();
  });

  it('when logged out (no token stored), does NOT show the notice', async () => {
    await AsyncStorage.removeItem('token');

    await onRemoteMessage(push(pushData), 'background');

    expect(receiveJobFinished).not.toHaveBeenCalled();
    expect(showOfferAlert).not.toHaveBeenCalled();
  });

  it('swallows a rejection from receiveJobFinished so push handling does not crash', async () => {
    (receiveJobFinished as jest.Mock).mockRejectedValueOnce(
      new Error('notification permission denied'),
    );

    await expect(
      onRemoteMessage(push(pushData), 'background'),
    ).resolves.toBeUndefined();

    expect(receiveJobFinished).toHaveBeenCalledTimes(1);
  });
});
