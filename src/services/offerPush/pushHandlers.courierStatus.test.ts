import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FirebaseMessagingTypes } from '@react-native-firebase/messaging';
import { queryClient } from '@app/services/queryClient';
import { QueryKeys } from '@app/utilities/queryKeys';
import { showOfferAlert } from './offerAlert';
import { onRemoteMessage } from './pushHandlers';

jest.mock('@app/navigation/navigationRef', () => ({
  isHomeInFront: jest.fn(() => Promise.resolve(false)),
}));

jest.mock('./offerAlert', () => ({
  cancelEndedOfferAlert: jest.fn(),
  showOfferAlert: jest.fn(),
  ACCEPT_ACTION: 'accept',
  DECLINE_ACTION: 'decline',
}));

// Spec 0066 (row 209, AC-6): a COURIER_STATUS_CHANGED data-only push refreshes
// in-progress jobs first and the rider second (awaited so headless background
// execution finishes both reads), and does nothing on a logged-out phone.
describe('onRemoteMessage COURIER_STATUS_CHANGED (spec 0066, row 209, AC-6)', () => {
  const pushDataOffline = {
    type: 'COURIER_STATUS_CHANGED',
    status: 'OFFLINE',
    changedAt: '2026-12-04T04:00:00.000Z',
  };

  const push = (data: Record<string, string>) =>
    ({ data } as unknown as FirebaseMessagingTypes.RemoteMessage);

  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each(['background', 'foreground'] as const)(
    'with a saved token (%s): refreshes inProgressOrders first, then user, and awaits both before returning',
    async where => {
      await AsyncStorage.setItem('token', 'courier-auth-token');

      const order: string[] = [];
      let resolveJobs!: () => void;
      let resolveUser!: () => void;

      jest
        .spyOn(queryClient, 'invalidateQueries')
        .mockImplementation((filters: any) => {
          const key = filters?.queryKey?.[0];
          order.push(key);
          if (key === QueryKeys.inProgressOrders) {
            return new Promise<void>(resolve => {
              resolveJobs = resolve;
            });
          }
          return new Promise<void>(resolve => {
            resolveUser = resolve;
          });
        });

      let handlerDone = false;
      const promise = onRemoteMessage(push(pushDataOffline), where).then(() => {
        handlerDone = true;
      });

      // Let AsyncStorage.getItem and languageReady settle
      for (let i = 0; i < 10; i++) {
        await Promise.resolve();
      }

      // Jobs invalidation started first; user must wait, and handler must still be awaiting
      expect(order).toEqual([QueryKeys.inProgressOrders]);
      expect(handlerDone).toBe(false);

      resolveJobs();
      for (let i = 0; i < 10; i++) {
        await Promise.resolve();
      }

      // Now user invalidation started; handler must still await it before resolving
      expect(order).toEqual([QueryKeys.inProgressOrders, QueryKeys.user]);
      expect(handlerDone).toBe(false);

      resolveUser();
      await promise;

      expect(handlerDone).toBe(true);
      expect(showOfferAlert).not.toHaveBeenCalled();
    },
  );

  it.each(['background', 'foreground'] as const)(
    'does nothing on a logged-out phone with no saved token (%s)',
    async where => {
      const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

      await onRemoteMessage(push(pushDataOffline), where);

      expect(invalidateSpy).not.toHaveBeenCalled();
      expect(showOfferAlert).not.toHaveBeenCalled();
    },
  );

  it('catches errors from refreshJobsThenRider so the push handler resolves cleanly', async () => {
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    await AsyncStorage.setItem('token', 'courier-auth-token');
    jest
      .spyOn(queryClient, 'invalidateQueries')
      .mockRejectedValueOnce(new Error('Network down'));

    await expect(
      onRemoteMessage(push(pushDataOffline), 'background'),
    ).resolves.toBeUndefined();

    expect(logSpy).toHaveBeenCalledWith(
      'Could not read the rider again',
      expect.any(Error),
    );
    logSpy.mockRestore();
  });
});
