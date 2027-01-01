import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { services } from '@app/services/service';
import {
  OutboxItem,
  dropDetectedFor,
  hasDetectedWaiting,
  flushOutbox,
  getOutboxItems,
  subscribeOutbox,
} from '@app/services/jobStepOutbox';
import {
  addDonePay,
  clearDoneNotice,
  setDoneNotice,
} from '@app/services/doneNotice';
import { ConnectionStatus } from '@app/services/liveConnection';
import { refreshShownMonths } from '@app/hooks/useEarnings';
import { hideInProgressOrderAfterDelivery } from '@app/utilities/inProgressListFilter';
import { QueryKeys } from '@app/utilities/queryKeys';

// How often the app tries again while steps wait for signal (spec 0009). A
// constant, not a co-op setting: it decides no pay and no assignment.
export const OUTBOX_RETRY_MS = 30 * 1000;

// How long a send waits for the server's list of jobs before it goes on without it (row 370).
const LIST_WAIT_MS = 3 * 1000;

// A "Delivered" that waited longer than this for signal says nothing on Home: it would speak of an old job
// (spec 0087, AC-11).
const DONE_NOTICE_MAX_WAIT_MS = 30 * 60 * 1000;

// Every outbox item, kept up to date. `useSyncExternalStore` is React's hook
// for reading a store that lives outside React: the component redraws
// whenever the store calls its listeners.
export const useOutboxItems = (): OutboxItem[] =>
  useSyncExternalStore(subscribeOutbox, getOutboxItems);

// Sends the rider's waiting job steps whenever there may be signal: after a
// tap, at login, when the live connection comes back, when the app comes to
// the front, and every 30 s while any wait (spec 0009, AC-3). Mounted once,
// in the socket provider.
export const useJobStepOutbox = (
  courierId: string | undefined,
  connection: ConnectionStatus,
): void => {
  const queryClient = useQueryClient();
  const items = useOutboxItems();
  // The rider logged in right now, read by a flush already under way before
  // each step (`useRef` holds a value that survives redraws without causing one).
  const riderNow = useRef(courierId);
  riderNow.current = courierId;
  const waiting =
    courierId !== undefined &&
    items.some(
      item => item.courierId === courierId && item.state === 'waiting',
    );

  // Spec 0087 (AC-11): "Delivered" on Home, then the job's own stored pay. Asked of the server now, never
  // taken from the phone: an older answer there was made before the drop off, so without the pay.
  const sayDelivered = useCallback(
    (deliveryId: string) => {
      setDoneNotice({ kind: 'delivered', deliveryId });
      services.earningsService
        .getDelivery(deliveryId)
        .then(detail => {
          // Logged out, or another rider, while it was on its way.
          if (riderNow.current !== courierId) {
            return;
          }
          queryClient.setQueryData(
            [QueryKeys.earningsDelivery, deliveryId],
            detail,
          );
          addDonePay(deliveryId, {
            cents: detail.breakdown.totalCents,
            currencyCode: detail.currencyCode,
          });
        })
        // No amount then: Earnings has it.
        .catch(error => console.log("Could not read the job's pay", error));
    },
    [courierId, queryClient],
  );

  const flush = useCallback(() => {
    if (!courierId) {
      return;
    }
    const send = () =>
      flushOutbox(
        courierId,
        services.orderService.sendJobStep,
        (item, outcome) => {
          // An answer that comes after a logout says nothing to whoever logs in next.
          const sameRider = riderNow.current === courierId;
          if (outcome === 'sent' && item.step === 'delivered') {
            // Its row must not come back from a list fetched a moment too early.
            hideInProgressOrderAfterDelivery(item.deliveryId);
            [QueryKeys.earningsMonth, QueryKeys.earningsDelivery].forEach(key =>
              queryClient.invalidateQueries({ queryKey: [key] }),
            );
            refreshShownMonths(queryClient);
            if (
              sameRider &&
              Date.now() - item.tappedAt <= DONE_NOTICE_MAX_WAIT_MS
            ) {
              sayDelivered(item.deliveryId);
            }
          }
          if (sameRider && outcome === 'sent' && item.step === 'picked_up') {
            // On to the next job: the last one's notice has been there long enough.
            clearDoneNotice();
          }
          // Sent or refused, the server has the last word on the list.
          queryClient.invalidateQueries({
            queryKey: [QueryKeys.inProgressOrders],
          });
        },
        () => riderNow.current,
      );
    // Row 370: an arrival the app noticed goes out only for a job the rider still has, by the server's own list (the
    // phone's may be old after a loss of signal). With no answer the steps are tried as before.
    const dropWhatIsGone = async () => {
      if (!(await hasDetectedWaiting(courierId))) {
        return;
      }
      // Asked directly, not through the query cache: a refetch of that list would cancel this read and skip the check.
      // `Promise.race` answers with whichever ends first, so a weak signal never holds a tapped step for long.
      let timer: ReturnType<typeof setTimeout> | undefined;
      const jobs = await Promise.race([
        services.orderService.getInProgressOrders(),
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(
            () => reject(new Error('timed out')),
            LIST_WAIT_MS,
          );
        }),
      ]).finally(() => clearTimeout(timer));
      // The list of whoever is logged in: another rider's says nothing about this one's jobs.
      if (riderNow.current !== courierId) {
        return;
      }
      const dropped = await dropDetectedFor(
        courierId,
        new Set(jobs.map(job => job.id)),
      );
      if (dropped) {
        // The phone still showed a job that is gone.
        queryClient.invalidateQueries({
          queryKey: [QueryKeys.inProgressOrders],
        });
      }
    };
    dropWhatIsGone()
      .catch(error => console.log('Could not check the jobs held', error))
      .then(send)
      .catch(error => console.log('Job step outbox: send failed', error));
  }, [courierId, queryClient, sayDelivered]);

  // A new tap, or a login with steps left from before.
  useEffect(() => {
    if (waiting) {
      flush();
    }
  }, [items, waiting, flush]);

  // The live connection is back: the server can be reached again.
  useEffect(() => {
    if (connection === 'connected') {
      flush();
    }
  }, [connection, flush]);

  // The app comes to the front.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        flush();
      }
    });
    return () => subscription.remove();
  }, [flush]);

  // Every 30 s while steps wait.
  useEffect(() => {
    if (!waiting) {
      return;
    }
    const timer = setInterval(flush, OUTBOX_RETRY_MS);
    return () => clearInterval(timer);
  }, [waiting, flush]);
};
