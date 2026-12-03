import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FirebaseMessagingTypes } from '@react-native-firebase/messaging';
import { queryClient } from '@app/services/queryClient';
import { receiveDispatchStopNotice } from '@app/services/dispatchStopNotice/dispatchStopNotice';
import { receiveSplitDecision } from '@app/services/splitNotice/splitNotice';
import { receiveRemovalDecision } from '@app/services/removalNotice/removalNotice';
import { onRemoteMessage } from './pushHandlers';

jest.mock('@app/services/dispatchStopNotice/dispatchStopNotice', () => ({
  receiveDispatchStopNotice: jest.fn(() => Promise.resolve()),
}));

jest.mock('@app/services/splitNotice/splitNotice', () => ({
  receiveSplitDecision: jest.fn(() => Promise.resolve()),
}));

jest.mock('@app/services/removalNotice/removalNotice', () => ({
  receiveRemovalDecision: jest.fn(() => Promise.resolve()),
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

// Row 207 (spec 0014 follow-up): a DISPATCH_STOP_CHANGED push hands its data to
// receiveDispatchStopNotice only when a rider is logged in on this phone.
describe('onRemoteMessage DISPATCH_STOP_CHANGED (spec 0014, row 207)', () => {
  const pushDataStopped = {
    type: 'DISPATCH_STOP_CHANGED',
    kind: 'STOPPED',
    stopId: 'stop-push-1',
    message: 'Dispatch is stopped until 17:00 (heat).',
    messageCode: 'DISPATCH_STOPPED_RIDER',
    messageParams: JSON.stringify({
      reason: 'HEAT',
      until: '2026-07-15T14:00:00Z',
    }),
    sentAt: '2026-07-15T10:00:00Z',
  };

  const pushDataRestarted = {
    type: 'DISPATCH_STOP_CHANGED',
    kind: 'RESTARTED',
    stopId: 'stop-push-1',
    message: '',
    messageCode: '',
    messageParams: '',
    sentAt: '2026-07-15T14:00:00Z',
  };

  const push = (data: Record<string, string>) =>
    ({ data } as unknown as FirebaseMessagingTypes.RemoteMessage);

  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
  });

  it.each(['background', 'foreground'] as const)(
    'passes a STOPPED push to receiveDispatchStopNotice when a token is saved (%s)',
    async state => {
      await AsyncStorage.setItem('token', 'courier-auth-token');

      await onRemoteMessage(push(pushDataStopped), state);

      expect(receiveDispatchStopNotice).toHaveBeenCalledTimes(1);
      expect(receiveDispatchStopNotice).toHaveBeenCalledWith(
        pushDataStopped,
        queryClient,
      );
    },
  );

  it('passes a RESTARTED push to receiveDispatchStopNotice when logged in', async () => {
    await AsyncStorage.setItem('token', 'courier-auth-token');

    await onRemoteMessage(push(pushDataRestarted), 'background');

    expect(receiveDispatchStopNotice).toHaveBeenCalledTimes(1);
    expect(receiveDispatchStopNotice).toHaveBeenCalledWith(
      pushDataRestarted,
      queryClient,
    );
  });

  it.each(['background', 'foreground'] as const)(
    'does nothing on a logged-out phone with no saved token (%s)',
    async state => {
      await onRemoteMessage(push(pushDataStopped), state);

      expect(receiveDispatchStopNotice).not.toHaveBeenCalled();
    },
  );

  it('does not trigger split or removal handlers for a DISPATCH_STOP_CHANGED push', async () => {
    await AsyncStorage.setItem('token', 'courier-auth-token');

    await onRemoteMessage(push(pushDataStopped), 'background');

    expect(receiveSplitDecision).not.toHaveBeenCalled();
    expect(receiveRemovalDecision).not.toHaveBeenCalled();
  });

  it('catches errors from receiveDispatchStopNotice so the push handler does not reject', async () => {
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    await AsyncStorage.setItem('token', 'courier-auth-token');
    (receiveDispatchStopNotice as jest.Mock).mockRejectedValueOnce(
      new Error('Notifee failed'),
    );

    await expect(
      onRemoteMessage(push(pushDataStopped), 'background'),
    ).resolves.toBeUndefined();
    logSpy.mockRestore();
  });

  it('does not call receiveDispatchStopNotice for another push type', async () => {
    await AsyncStorage.setItem('token', 'courier-auth-token');

    await onRemoteMessage(
      push({ ...pushDataStopped, type: 'SPLIT_REQUEST_DECIDED' }),
      'background',
    );

    expect(receiveDispatchStopNotice).not.toHaveBeenCalled();
  });
});
