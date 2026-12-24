import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee, { EventType } from '@notifee/react-native';
import { queryClient } from '@app/services/queryClient';
import { QueryKeys } from '@app/utilities/queryKeys';
import { isHomeInFront } from '@app/navigation/navigationRef';
import {
  ACCEPT_ACTION,
  cancelEndedOfferAlert,
  DECLINE_ACTION,
  showOfferAlert,
} from './offerAlert';
import { answerOffer } from './answerOffer';
import { markOfferAnswered, offerKeyOf } from './answeredOffers';
import { onNotificationEvent, onRemoteMessage } from './pushHandlers';
import { onOnlineSignDismissed } from '@app/services/onlineService';
import { alertNewCancelledJobs } from '@app/services/cancelledJobs/cancelledJobs';
import { parseOfferMessage } from './offerMessage';

jest.mock('@app/services/cancelledJobs/cancelledJobs', () => ({
  alertNewCancelledJobs: jest.fn(() => Promise.resolve([])),
}));

jest.mock('./offerMessage', () => {
  const actual = jest.requireActual('./offerMessage');
  return {
    ...actual,
    parseOfferMessage: jest.fn((...args: any[]) =>
      actual.parseOfferMessage(...args),
    ),
  };
});

jest.mock('@app/navigation/navigationRef', () => ({
  isHomeInFront: jest.fn(),
}));

jest.mock('@app/services/onlineService', () => ({
  onOnlineSignDismissed: jest.fn(),
}));

jest.mock('./offerAlert', () => ({
  cancelEndedOfferAlert: jest.fn(),
  cancelOfferAlert: jest.fn(),
  showOfferAlert: jest.fn(),
  ACCEPT_ACTION: 'accept',
  DECLINE_ACTION: 'decline',
}));

jest.mock('./answerOffer', () => ({
  answerOffer: jest.fn(),
}));

describe('pushHandlers (spec 0003, AC-6, AC-12)', () => {
  const newOfferData = {
    type: 'NEW_DELIVERY_OFFER',
    deliveryId: 'del-push-1',
    offeredAt: '2026-10-26T10:00:00.000Z',
    offerExpiresAt: '2026-10-26T10:01:00.000Z',
    serverNow: '2026-10-26T10:00:10.000Z',
    payTotal: '500',
    currencyCode: 'EUR',
    restaurantName: 'Gyros Express',
    dropoffArea: 'Center',
    distanceKm: '2.0',
    minutes: '10',
    insistent: '0',
  };

  beforeEach(async () => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    queryClient.clear();
    await AsyncStorage.clear();
    await AsyncStorage.setItem('token', 'courier-valid-token');
    (isHomeInFront as jest.Mock).mockResolvedValue(false);
    AppState.currentState = 'active';
  });

  afterEach(() => {
    queryClient.clear();
    jest.useRealTimers();
  });

  describe('AC-6: OFFER_ENDED push message', () => {
    it('cancels the alert, removes offer from TanStack Query cache, and invalidates newOrders', async () => {
      queryClient.setQueryData(
        [QueryKeys.newOrders],
        [{ id: 'del-keep' }, { id: 'del-ended-1' }],
      );

      const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

      await onRemoteMessage(
        {
          data: {
            type: 'OFFER_ENDED',
            deliveryId: 'del-ended-1',
            reason: 'EXPIRED',
          },
        } as any,
        'background',
      );

      // Cancels the alert with id = deliveryId and offeredAt = null
      expect(cancelEndedOfferAlert).toHaveBeenCalledWith('del-ended-1', null);

      // Query cache is updated in place
      const cached = queryClient.getQueryData<any[]>([QueryKeys.newOrders]);
      expect(cached?.map(o => o.id)).toEqual(['del-keep']);

      // Refetches
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.newOrders],
      });
    });

    it('Row 154: OFFER_ENDED with reason ANSWERED stops the alert and drops the offer card', async () => {
      const offeredAt = '2026-11-24T18:00:00.000Z';
      queryClient.setQueryData(
        [QueryKeys.newOrders],
        [
          { id: 'del-ans', offeredAt },
          { id: 'del-other', offeredAt: '2026-11-24T18:01:00.000Z' },
        ],
      );

      await onRemoteMessage(
        {
          data: {
            type: 'OFFER_ENDED',
            deliveryId: 'del-ans',
            reason: 'ANSWERED',
            offeredAt,
          },
        } as any,
        'background',
      );

      expect(cancelEndedOfferAlert).toHaveBeenCalledWith('del-ans', offeredAt);
      const cached = queryClient.getQueryData<any[]>([QueryKeys.newOrders]);
      expect(cached?.map(o => o.id)).toEqual(['del-other']);
    });

    it('Row 154: the phone that already answered is unaffected when OFFER_ENDED arrives', async () => {
      // On the phone that answered, the offer has already been cleared from the cache
      queryClient.setQueryData([QueryKeys.newOrders], []);

      await expect(
        onRemoteMessage(
          {
            data: {
              type: 'OFFER_ENDED',
              deliveryId: 'del-answered-already',
              reason: 'ANSWERED',
              offeredAt: '2026-11-24T18:00:00.000Z',
            },
          } as any,
          'background',
        ),
      ).resolves.not.toThrow();

      expect(cancelEndedOfferAlert).toHaveBeenCalledWith(
        'del-answered-already',
        '2026-11-24T18:00:00.000Z',
      );
      expect(queryClient.getQueryData([QueryKeys.newOrders])).toEqual([]);
    });

    it('Row 155: a late NEW_DELIVERY_OFFER push for an offer whose OFFER_ENDED already arrived is dropped silently', async () => {
      const offeredAt = '2026-11-24T18:00:00.000Z';

      // 1. OFFER_ENDED arrives first
      await onRemoteMessage(
        {
          data: {
            type: 'OFFER_ENDED',
            deliveryId: 'del-push-1',
            reason: 'EXPIRED',
            offeredAt,
          },
        } as any,
        'background',
      );

      // 2. Late NEW_DELIVERY_OFFER for the same delivery and offeredAt arrives
      await onRemoteMessage(
        {
          data: {
            ...newOfferData,
            deliveryId: 'del-push-1',
            offeredAt,
          },
        } as any,
        'background',
      );

      // It must be dropped silently: no alert posted
      expect(showOfferAlert).not.toHaveBeenCalled();
    });

    it('Row 155: a new offer of the same delivery with a later offeredAt still rings after an earlier OFFER_ENDED', async () => {
      const earlierOfferedAt = '2026-11-24T18:00:00.000Z';
      const laterOfferedAt = '2026-11-24T18:10:00.000Z';

      // 1. Earlier offer ended
      await onRemoteMessage(
        {
          data: {
            type: 'OFFER_ENDED',
            deliveryId: 'del-push-1',
            reason: 'EXPIRED',
            offeredAt: earlierOfferedAt,
          },
        } as any,
        'background',
      );

      // 2. New offer of the same delivery with later offeredAt arrives
      await onRemoteMessage(
        {
          data: {
            ...newOfferData,
            deliveryId: 'del-push-1',
            offeredAt: laterOfferedAt,
          },
        } as any,
        'background',
      );

      // Rings (alert is shown)
      expect(showOfferAlert).toHaveBeenCalledTimes(1);
      expect(showOfferAlert).toHaveBeenCalledWith(
        expect.objectContaining({
          deliveryId: 'del-push-1',
          offeredAt: laterOfferedAt,
        }),
        expect.any(Number),
        'full-screen',
      );
    });

    it('Row 155: without offeredAt on the ended message, nothing is remembered to silence future offers', async () => {
      // 1. OFFER_ENDED with no offeredAt arrives (older server)
      await onRemoteMessage(
        {
          data: {
            type: 'OFFER_ENDED',
            deliveryId: 'del-push-1',
            reason: 'EXPIRED',
          },
        } as any,
        'background',
      );

      // 2. A new offer of the same delivery arrives
      await onRemoteMessage(
        {
          data: {
            ...newOfferData,
            deliveryId: 'del-push-1',
            offeredAt: '2026-11-24T18:05:00.000Z',
          },
        } as any,
        'background',
      );

      // Nothing was stored in answered_offer_ids, so the new offer is NOT dropped
      expect(showOfferAlert).toHaveBeenCalledTimes(1);
    });

    it('Review fix: OFFER_ENDED keeps a cached offer of the same delivery if offeredAt differs', async () => {
      const olderOfferedAt = '2026-11-24T18:00:00.000Z';
      const newerOfferedAt = '2026-11-24T18:05:00.000Z';

      queryClient.setQueryData(
        [QueryKeys.newOrders],
        [
          { id: 'del-1', offeredAt: newerOfferedAt },
          { id: 'del-2', offeredAt: olderOfferedAt },
        ],
      );

      // Older offer ended arrives
      await onRemoteMessage(
        {
          data: {
            type: 'OFFER_ENDED',
            deliveryId: 'del-1',
            reason: 'EXPIRED',
            offeredAt: olderOfferedAt,
          },
        } as any,
        'background',
      );

      // del-1 with newerOfferedAt is kept in cache
      const cached = queryClient.getQueryData<any[]>([QueryKeys.newOrders]);
      expect(cached).toEqual([
        { id: 'del-1', offeredAt: newerOfferedAt },
        { id: 'del-2', offeredAt: olderOfferedAt },
      ]);
    });

    it('Spec 0058 (AC-4): OFFER_ENDED with reason WITHDRAWN drops only that offer, cancels its alert, and shows no notice (background and foreground)', async () => {
      const offeredAt = '2026-12-01T19:00:00.000Z';
      queryClient.setQueryData(
        [QueryKeys.newOrders],
        [
          { id: 'del-withdrawn', offeredAt },
          { id: 'del-partner', offeredAt },
        ],
      );
      const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

      await onRemoteMessage(
        {
          data: {
            type: 'OFFER_ENDED',
            deliveryId: 'del-withdrawn',
            reason: 'WITHDRAWN',
            offeredAt,
          },
        } as any,
        'background',
      );

      expect(cancelEndedOfferAlert).toHaveBeenCalledWith(
        'del-withdrawn',
        offeredAt,
      );
      // Only the withdrawn delivery is dropped; the other offer stays in cache
      const cachedAfterBg = queryClient.getQueryData<any[]>([
        QueryKeys.newOrders,
      ]);
      expect(cachedAfterBg?.map(o => o.id)).toEqual(['del-partner']);
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.newOrders],
      });
      // No notification or alert of its own is shown
      expect(notifee.displayNotification).not.toHaveBeenCalled();
      expect(showOfferAlert).not.toHaveBeenCalled();

      // Same behaviour when received in the foreground (e.g. an untimed hand offer with no offeredAt)
      (cancelEndedOfferAlert as jest.Mock).mockClear();
      invalidateSpy.mockClear();
      await onRemoteMessage(
        {
          data: {
            type: 'OFFER_ENDED',
            deliveryId: 'del-partner',
            reason: 'WITHDRAWN',
            offeredAt: '',
          },
        } as any,
        'foreground',
      );

      expect(cancelEndedOfferAlert).toHaveBeenCalledWith('del-partner', null);
      expect(queryClient.getQueryData([QueryKeys.newOrders])).toEqual([]);
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.newOrders],
      });
      expect(notifee.displayNotification).not.toHaveBeenCalled();
      expect(showOfferAlert).not.toHaveBeenCalled();
    });

    it('Spec 0058 (AC-4): late NEW_DELIVERY_OFFER for a WITHDRAWN offer stays silent, while a later offer still rings', async () => {
      const withdrawnOfferedAt = '2026-12-01T19:00:00.000Z';
      const laterOfferedAt = '2026-12-01T19:15:00.000Z';

      await onRemoteMessage(
        {
          data: {
            type: 'OFFER_ENDED',
            deliveryId: 'del-push-1',
            reason: 'WITHDRAWN',
            offeredAt: withdrawnOfferedAt,
          },
        } as any,
        'background',
      );

      // Late push for the withdrawn offer does not ring
      await onRemoteMessage(
        {
          data: {
            ...newOfferData,
            deliveryId: 'del-push-1',
            offeredAt: withdrawnOfferedAt,
          },
        } as any,
        'background',
      );
      expect(showOfferAlert).not.toHaveBeenCalled();

      // A newer offer of the same delivery still rings
      await onRemoteMessage(
        {
          data: {
            ...newOfferData,
            deliveryId: 'del-push-1',
            offeredAt: laterOfferedAt,
          },
        } as any,
        'background',
      );
      expect(showOfferAlert).toHaveBeenCalledTimes(1);
    });

    it('Spec 0058 (AC-4): OFFER_ENDED with reason WITHDRAWN ignores missing deliveryId and keeps newer cached offers', async () => {
      const olderOfferedAt = '2026-12-01T19:00:00.000Z';
      const newerOfferedAt = '2026-12-01T19:05:00.000Z';
      queryClient.setQueryData(
        [QueryKeys.newOrders],
        [{ id: 'del-1', offeredAt: newerOfferedAt }],
      );

      // Older WITHDRAWN leaves newer cached offer alone
      await onRemoteMessage(
        {
          data: {
            type: 'OFFER_ENDED',
            deliveryId: 'del-1',
            reason: 'WITHDRAWN',
            offeredAt: olderOfferedAt,
          },
        } as any,
        'background',
      );
      expect(queryClient.getQueryData([QueryKeys.newOrders])).toEqual([
        { id: 'del-1', offeredAt: newerOfferedAt },
      ]);

      // Failure edge case: WITHDRAWN push missing deliveryId is ignored silently
      (cancelEndedOfferAlert as jest.Mock).mockClear();
      await onRemoteMessage(
        {
          data: {
            type: 'OFFER_ENDED',
            deliveryId: '',
            reason: 'WITHDRAWN',
            offeredAt: olderOfferedAt,
          },
        } as any,
        'background',
      );
      expect(cancelEndedOfferAlert).not.toHaveBeenCalled();
      expect(notifee.displayNotification).not.toHaveBeenCalled();
      expect(queryClient.getQueryData([QueryKeys.newOrders])).toEqual([
        { id: 'del-1', offeredAt: newerOfferedAt },
      ]);
    });
  });

  describe('Spec 0015: JOB_CANCELLED push message', () => {
    it('row 377: tells the alert the rider left it, when the push says so', async () => {
      await onRemoteMessage(
        {
          data: {
            type: 'JOB_CANCELLED',
            deliveryId: 'del-left-1',
            leftSplit: 'true',
          },
        } as any,
        'background',
      );

      expect(alertNewCancelledJobs).toHaveBeenCalledWith([
        { id: 'del-left-1', pickupBusinessName: '', leftSplit: true },
      ]);
    });

    it('raises alertNewCancelledJobs and invalidates cancelledJobs when token is stored', async () => {
      const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

      await onRemoteMessage(
        {
          data: {
            type: 'JOB_CANCELLED',
            deliveryId: 'del-cancelled-123',
          },
        } as any,
        'background',
      );

      expect(alertNewCancelledJobs).toHaveBeenCalledWith([
        {
          id: 'del-cancelled-123',
          pickupBusinessName: '',
          leftSplit: false,
        },
      ]);
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.cancelledJobs],
      });
      expect(parseOfferMessage).not.toHaveBeenCalled();
      expect(showOfferAlert).not.toHaveBeenCalled();
    });

    it('does nothing when no token is stored and never reaches offer parsing', async () => {
      await AsyncStorage.removeItem('token');
      const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

      await onRemoteMessage(
        {
          data: {
            type: 'JOB_CANCELLED',
            deliveryId: 'del-cancelled-123',
          },
        } as any,
        'background',
      );

      expect(alertNewCancelledJobs).not.toHaveBeenCalled();
      expect(invalidateSpy).not.toHaveBeenCalled();
      expect(parseOfferMessage).not.toHaveBeenCalled();
      expect(showOfferAlert).not.toHaveBeenCalled();
    });

    it('does nothing when deliveryId is missing or not a string', async () => {
      const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

      await onRemoteMessage(
        {
          data: {
            type: 'JOB_CANCELLED',
          },
        } as any,
        'background',
      );

      expect(alertNewCancelledJobs).not.toHaveBeenCalled();
      expect(invalidateSpy).not.toHaveBeenCalled();
      expect(parseOfferMessage).not.toHaveBeenCalled();
    });
  });

  describe('AC-12: Foreground rule & screen placement', () => {
    it('with Home in front and app active, no system notification is posted', async () => {
      (isHomeInFront as jest.Mock).mockResolvedValue(true);
      AppState.currentState = 'active';

      await onRemoteMessage({ data: newOfferData } as any, 'foreground');

      // No system alert posted because Home is in front
      expect(showOfferAlert).not.toHaveBeenCalled();
    });

    it('with Home as current route but AppState not active (e.g. background), still posts an alert', async () => {
      (isHomeInFront as jest.Mock).mockResolvedValue(true);
      AppState.currentState = 'background';

      await onRemoteMessage({ data: newOfferData } as any, 'foreground');

      // Home counts as in front only when the app is active; in background it must still post an alert
      expect(showOfferAlert).toHaveBeenCalledTimes(1);
      expect(showOfferAlert).toHaveBeenCalledWith(
        expect.objectContaining({ deliveryId: 'del-push-1' }),
        expect.any(Number),
        'full-screen',
      );
    });

    it('on any other screen (Home not in front), posts a heads-up alert with id = deliveryId', async () => {
      (isHomeInFront as jest.Mock).mockResolvedValue(false);
      AppState.currentState = 'active';

      await onRemoteMessage({ data: newOfferData } as any, 'foreground');

      expect(showOfferAlert).toHaveBeenCalledTimes(1);
      expect(showOfferAlert).toHaveBeenCalledWith(
        expect.objectContaining({ deliveryId: 'del-push-1' }),
        expect.any(Number),
        'heads-up',
      );
    });

    it('in background, posts a full-screen alert with id = deliveryId', async () => {
      AppState.currentState = 'background';

      await onRemoteMessage({ data: newOfferData } as any, 'background');

      expect(showOfferAlert).toHaveBeenCalledTimes(1);
      expect(showOfferAlert).toHaveBeenCalledWith(
        expect.objectContaining({ deliveryId: 'del-push-1' }),
        expect.any(Number),
        'full-screen',
      );
    });

    it('a repeat of the same offer replaces rather than duplicates (uses same delivery id)', async () => {
      (isHomeInFront as jest.Mock).mockResolvedValue(false);

      await onRemoteMessage({ data: newOfferData } as any, 'background');
      await onRemoteMessage({ data: newOfferData } as any, 'background');

      expect(showOfferAlert).toHaveBeenCalledTimes(2);
      expect(showOfferAlert).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({ deliveryId: 'del-push-1' }),
        expect.any(Number),
        'full-screen',
      );
      expect(showOfferAlert).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ deliveryId: 'del-push-1' }),
        expect.any(Number),
        'full-screen',
      );
    });
  });

  describe('Deduplication & session guards', () => {
    it('does not post alert if phone has no logged in user (token missing)', async () => {
      await AsyncStorage.removeItem('token');

      await onRemoteMessage({ data: newOfferData } as any, 'background');

      expect(showOfferAlert).not.toHaveBeenCalled();
    });

    it('does not post alert if offer has already been answered on this phone', async () => {
      markOfferAnswered(
        offerKeyOf(newOfferData.deliveryId, newOfferData.offeredAt),
      );

      await onRemoteMessage({ data: newOfferData } as any, 'background');

      expect(showOfferAlert).not.toHaveBeenCalled();
    });
  });

  describe('onNotificationEvent', () => {
    const validNotificationData = {
      kind: 'offer-alert',
      deliveryId: 'del-action-1',
      offeredAt: '2026-10-26T10:00:00.000Z',
      deadlineAt: '1700000000000',
      payTotal: '500',
      currencyCode: 'EUR',
      restaurantName: 'Gyros Express',
      dropoffArea: 'Center',
      distanceKm: '2.0',
      minutes: '10',
      insistent: '',
    };

    it('calls answerOffer with accept when Accept button is pressed', async () => {
      await onNotificationEvent({
        type: EventType.ACTION_PRESS,
        detail: {
          pressAction: { id: ACCEPT_ACTION },
          notification: { data: validNotificationData },
        },
      } as any);

      expect(answerOffer).toHaveBeenCalledWith(
        expect.objectContaining({ deliveryId: 'del-action-1' }),
        'accept',
      );
    });

    it('calls answerOffer with decline when Decline button is pressed', async () => {
      await onNotificationEvent({
        type: EventType.ACTION_PRESS,
        detail: {
          pressAction: { id: DECLINE_ACTION },
          notification: { data: validNotificationData },
        },
      } as any);

      expect(answerOffer).toHaveBeenCalledWith(
        expect.objectContaining({ deliveryId: 'del-action-1' }),
        'decline',
      );
    });

    it('routes EventType.DISMISSED to onOnlineSignDismissed with notification id (spec 0008, AC-3)', async () => {
      await onNotificationEvent({
        type: EventType.DISMISSED,
        detail: {
          notification: { id: 'online-status' },
        },
      } as any);

      expect(onOnlineSignDismissed).toHaveBeenCalledTimes(1);
      expect(onOnlineSignDismissed).toHaveBeenCalledWith('online-status');
      expect(answerOffer).not.toHaveBeenCalled();
    });

    it('ignores unknown action ids on ACTION_PRESS', async () => {
      // Unknown action id
      await onNotificationEvent({
        type: EventType.ACTION_PRESS,
        detail: {
          pressAction: { id: 'unknown-action' },
          notification: { data: validNotificationData },
        },
      } as any);
      expect(answerOffer).not.toHaveBeenCalled();
    });
  });
});
