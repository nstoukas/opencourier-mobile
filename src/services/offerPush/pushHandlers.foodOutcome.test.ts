import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FirebaseMessagingTypes } from '@react-native-firebase/messaging';
import { queryClient } from '@app/services/queryClient';
import { receiveFoodOutcome } from '@app/services/foodOutcomeNotice/foodOutcomeNotice';
import { onRemoteMessage } from './pushHandlers';
import { showOfferAlert } from './offerAlert';

jest.mock('@app/services/foodOutcomeNotice/foodOutcomeNotice', () => ({
  receiveFoodOutcome: jest.fn(() => Promise.resolve()),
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

// Spec 0081 (AC-13): FOOD_OUTCOME_BY_DISPATCH push forwards to receiveFoodOutcome only when logged in.
describe('onRemoteMessage FOOD_OUTCOME_BY_DISPATCH (spec 0081, AC-13)', () => {
  const pushData = {
    type: 'FOOD_OUTCOME_BY_DISPATCH',
    deliveryId: '1a2b3c4d-1111-2222-3333-444455556666',
    shortId: '1a2b3c4d',
    outcome: 'RETURNED',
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

  it('when logged in, forwards background push data and queryClient to receiveFoodOutcome', async () => {
    await onRemoteMessage(push(pushData), 'background');

    expect(receiveFoodOutcome).toHaveBeenCalledTimes(1);
    expect(receiveFoodOutcome).toHaveBeenCalledWith(pushData, queryClient);
    expect(showOfferAlert).not.toHaveBeenCalled();
  });

  it('when logged in, forwards foreground push data and queryClient to receiveFoodOutcome', async () => {
    const foregroundData = { ...pushData, outcome: 'NOT_RETURNED' };
    await onRemoteMessage(push(foregroundData), 'foreground');

    expect(receiveFoodOutcome).toHaveBeenCalledTimes(1);
    expect(receiveFoodOutcome).toHaveBeenCalledWith(
      foregroundData,
      queryClient,
    );
    expect(showOfferAlert).not.toHaveBeenCalled();
  });

  it('when logged out (no token stored), does NOT show the notice or refetch', async () => {
    await AsyncStorage.removeItem('token');

    await onRemoteMessage(push(pushData), 'background');

    expect(receiveFoodOutcome).not.toHaveBeenCalled();
    expect(showOfferAlert).not.toHaveBeenCalled();
  });

  it('swallows a rejection from receiveFoodOutcome so push handling does not crash', async () => {
    (receiveFoodOutcome as jest.Mock).mockRejectedValueOnce(
      new Error('notification permission denied'),
    );

    await expect(
      onRemoteMessage(push(pushData), 'background'),
    ).resolves.toBeUndefined();

    expect(receiveFoodOutcome).toHaveBeenCalledTimes(1);
  });
});
