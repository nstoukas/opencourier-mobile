import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee from '@notifee/react-native';
import type { FirebaseMessagingTypes } from '@react-native-firebase/messaging';
import { Platform } from 'react-native';
import { queryClient } from '@app/services/queryClient';
import { QueryKeys } from '@app/utilities/queryKeys';
import {
  fetchTakenAwayJobs,
  TakenAwayJob,
} from '@app/services/takenAwayJobs/takenAwayJobs';
import { CANCELLED_JOBS_CHANNEL_ID } from '@app/services/cancelledJobs/cancelledJobs';
import { onRemoteMessage } from './pushHandlers';

// Keep the real alertNewTakenAway so we verify REASSIGNED rings and DISPATCH_STOP stays silent,
// while stubbing only the HTTP call fetchTakenAwayJobs.
jest.mock('@app/services/takenAwayJobs/takenAwayJobs', () => {
  const actual = jest.requireActual(
    '@app/services/takenAwayJobs/takenAwayJobs',
  );
  return {
    ...actual,
    fetchTakenAwayJobs: jest.fn(),
  };
});

jest.mock('@app/navigation/navigationRef', () => ({
  isHomeInFront: jest.fn(() => Promise.resolve(false)),
}));

jest.mock('./offerAlert', () => ({
  cancelOfferAlert: jest.fn(),
  showOfferAlert: jest.fn(),
  ACCEPT_ACTION: 'accept',
  DECLINE_ACTION: 'decline',
}));

const makeJob = (overrides: Partial<TakenAwayJob> = {}): TakenAwayJob => ({
  id: 'evt-push-1',
  deliveryId: 'cmxjdm95i00cuijayol985ujg',
  orderReference: null,
  restaurantName: 'Souvlaki Central',
  kind: 'REASSIGNED',
  takenAt: '2026-12-12T10:00:00.000Z',
  pickedUp: false,
  payAmount: 300,
  currencyCode: 'EUR',
  ...overrides,
});

const push = (data: Record<string, string>) =>
  ({ data } as unknown as FirebaseMessagingTypes.RemoteMessage);

describe('onRemoteMessage JOB_TAKEN_AWAY (spec 0070, AC-1, AC-9)', () => {
  const originalOS = Platform.OS;

  beforeEach(async () => {
    Platform.OS = 'android';
    jest.clearAllMocks();
    await AsyncStorage.clear();
  });

  afterEach(() => {
    Platform.OS = originalOS;
    jest.restoreAllMocks();
  });

  it.each(['background', 'foreground'] as const)(
    'fetches the list, rings on the cancelled channel for REASSIGNED, and invalidates takenAwayJobs (%s)',
    async where => {
      await AsyncStorage.setItem('token', 'courier-auth-token');
      const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');
      (fetchTakenAwayJobs as jest.Mock).mockResolvedValueOnce([
        makeJob({
          id: 'evt-push-reassign',
          kind: 'REASSIGNED',
          restaurantName: 'Taverna Volos',
        }),
      ]);

      await onRemoteMessage(
        push({
          type: 'JOB_TAKEN_AWAY',
          deliveryId: 'cmxjdm95i00cuijayol985ujg',
          kind: 'REASSIGNED',
        }),
        where,
      );

      expect(fetchTakenAwayJobs).toHaveBeenCalledTimes(1);
      expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
      expect(notifee.displayNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'taken-away-evt-push-reassign',
          title: 'Given to another rider',
          body: 'Taverna Volos',
          android: expect.objectContaining({
            channelId: CANCELLED_JOBS_CHANNEL_ID,
          }),
        }),
      );
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.takenAwayJobs],
      });
    },
  );

  it('fetches and invalidates takenAwayJobs for DISPATCH_STOP without displaying any notification (AC-9)', async () => {
    await AsyncStorage.setItem('token', 'courier-auth-token');
    const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');
    (fetchTakenAwayJobs as jest.Mock).mockResolvedValueOnce([
      makeJob({
        id: 'evt-push-stop',
        kind: 'DISPATCH_STOP',
        restaurantName: 'Bakery Alpha',
      }),
    ]);

    await onRemoteMessage(
      push({
        type: 'JOB_TAKEN_AWAY',
        deliveryId: 'cmxjdm95i00cuijayol985ujg',
        kind: 'DISPATCH_STOP',
      }),
      'background',
    );

    expect(fetchTakenAwayJobs).toHaveBeenCalledTimes(1);
    expect(notifee.displayNotification).not.toHaveBeenCalled();
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: [QueryKeys.takenAwayJobs],
    });
  });

  it('does nothing when no rider is logged in (no token)', async () => {
    const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

    await onRemoteMessage(
      push({
        type: 'JOB_TAKEN_AWAY',
        deliveryId: 'cmxjdm95i00cuijayol985ujg',
        kind: 'REASSIGNED',
      }),
      'background',
    );

    expect(fetchTakenAwayJobs).not.toHaveBeenCalled();
    expect(notifee.displayNotification).not.toHaveBeenCalled();
    expect(invalidateSpy).not.toHaveBeenCalled();
  });

  it('does not throw or alert when fetchTakenAwayJobs fails (no signal), and still invalidates the query', async () => {
    await AsyncStorage.setItem('token', 'courier-auth-token');
    const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');
    (fetchTakenAwayJobs as jest.Mock).mockRejectedValueOnce(
      new Error('No network'),
    );

    await expect(
      onRemoteMessage(
        push({
          type: 'JOB_TAKEN_AWAY',
          deliveryId: 'cmxjdm95i00cuijayol985ujg',
          kind: 'REASSIGNED',
        }),
        'background',
      ),
    ).resolves.toBeUndefined();

    expect(notifee.displayNotification).not.toHaveBeenCalled();
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: [QueryKeys.takenAwayJobs],
    });
  });

  it('does not fetch taken away jobs for an unrelated push type', async () => {
    await AsyncStorage.setItem('token', 'courier-auth-token');

    await onRemoteMessage(
      push({
        type: 'JOB_CANCELLED',
        deliveryId: 'del-other',
      }),
      'background',
    );

    expect(fetchTakenAwayJobs).not.toHaveBeenCalled();
  });
});
