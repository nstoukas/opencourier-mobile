import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FirebaseMessagingTypes } from '@react-native-firebase/messaging';
import { queryClient } from '@app/services/queryClient';
import { receiveJobAccepted } from '@app/services/jobAccepted/jobAccepted';
import { onRemoteMessage } from './pushHandlers';
import { showOfferAlert } from './offerAlert';

jest.mock('@app/services/jobAccepted/jobAccepted', () => ({
  receiveJobAccepted: jest.fn(() => Promise.resolve()),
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

// Row 368: JOB_ACCEPTED_BY_DISPATCH push shows the notice only when logged in.
describe('onRemoteMessage JOB_ACCEPTED_BY_DISPATCH (row 368)', () => {
  const pushData = {
    type: 'JOB_ACCEPTED_BY_DISPATCH',
    deliveryId: '1a2b3c4d-1111-2222-3333-444455556666',
    shortId: '1a2b3c4d',
    acceptedAt: '2026-12-24T12:00:00.000Z',
    handBackUntil: '',
  };

  const push = (data: Record<string, string>) =>
    ({ data } as unknown as FirebaseMessagingTypes.RemoteMessage);

  beforeEach(async () => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    queryClient.clear();
    await AsyncStorage.clear();
    await AsyncStorage.setItem('token', 'courier-valid-token');
  });

  afterEach(() => {
    queryClient.clear();
    jest.useRealTimers();
  });

  it('when logged in (token stored), forwards push data to receiveJobAccepted in background', async () => {
    await onRemoteMessage(push(pushData), 'background');

    expect(receiveJobAccepted).toHaveBeenCalledTimes(1);
    expect(receiveJobAccepted).toHaveBeenCalledWith(pushData, queryClient);
    expect(showOfferAlert).not.toHaveBeenCalled();
  });

  it('when logged in, forwards push data to receiveJobAccepted in foreground too', async () => {
    const foregroundData = {
      ...pushData,
      handBackUntil: '2026-12-24T12:01:00.000Z',
    };
    await onRemoteMessage(push(foregroundData), 'foreground');

    expect(receiveJobAccepted).toHaveBeenCalledTimes(1);
    expect(receiveJobAccepted).toHaveBeenCalledWith(
      foregroundData,
      queryClient,
    );
    expect(showOfferAlert).not.toHaveBeenCalled();
  });

  it('when logged out (no token stored), does NOT show the notice', async () => {
    await AsyncStorage.removeItem('token');

    await onRemoteMessage(push(pushData), 'background');

    expect(receiveJobAccepted).not.toHaveBeenCalled();
    expect(showOfferAlert).not.toHaveBeenCalled();
  });

  it('swallows a rejection from receiveJobAccepted so push handling does not crash', async () => {
    (receiveJobAccepted as jest.Mock).mockRejectedValueOnce(
      new Error('notification permission denied'),
    );

    await expect(
      onRemoteMessage(push(pushData), 'background'),
    ).resolves.toBeUndefined();

    expect(receiveJobAccepted).toHaveBeenCalledTimes(1);
  });
});
