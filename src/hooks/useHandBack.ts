import { showDialog } from '@app/services/dialog';
import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { services } from '@app/services/service';
import { dropWaitingSteps } from '@app/services/jobStepOutbox';
import { dropHeldArrival } from '@app/services/heldArrivals';
import { endHandBack, startHandBack } from '@app/services/handBackInFlight';
import { Order } from '@app/types/types';
import { QueryKeys } from '@app/utilities/queryKeys';
import { handBackSecondsLeft } from '@app/utilities/handBackWindow';
import { serverMessage } from './useMoveDropoffPin';
import {
  checkAfterNoAnswer,
  gotNoAnswer,
  type NoAnswerOutcome,
} from '@app/services/afterNoAnswer';

// Seconds left in a job's free hand back window (spec 0020, AC-9), counted on
// the phone's clock. The screen is drawn again once a second, and only while
// the window is open: at 0 the timer stops and nothing ticks.
export const useHandBackCountdown = (
  untilOnPhone: number | null | undefined,
): number => {
  // Only changed to make React draw again; the value itself is not used.
  const [, setTick] = useState(0);
  const secondsLeft = handBackSecondsLeft(untilOnPhone, Date.now());
  const open = secondsLeft > 0;

  useEffect(() => {
    if (!open) {
      return;
    }
    const timer = setInterval(() => setTick(tick => tick + 1), 1000);
    // React runs this when the window closes or the card goes away.
    return () => clearInterval(timer);
  }, [open]);

  return secondsLeft;
};

// The rider's Hand back (spec 0020, AC-9): ask, send, and say what happened.
// Online only, like the pin move: with no signal it says so and sends nothing
// later. `courierId` is the rider logged in, whose waiting steps for the
// delivery are dropped once it is handed back. `handingBackId` is the delivery
// being sent, so its button can spin and ignore taps.
export const useHandBack = (courierId: string | undefined) => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [handingBackId, setHandingBackId] = useState<string | null>(null);
  // State updates land on the next render; this ref stops a second send
  // started in the same instant at once.
  const sendingRef = useRef(false);

  // The sentence for a step that did not land, or whose fate is unknown (row 208).
  const alertFailure = useCallback(
    (error: unknown, outcome: NoAnswerOutcome | null) => {
      const answered = axios.isAxiosError(error) && !!error.response;
      // A 409 carries the server's sentence (at the restaurant, the window
      // is over, the order changed); a 404 says it is not theirs.
      const notYours =
        axios.isAxiosError(error) && error.response?.status === 404;
      // Row 47 live check: the sentence goes in the body, which Android shows
      // whole; as the title it was cut after two lines ("…το κατ…").
      showDialog({
        body:
          outcome === 'UNKNOWN'
            ? t('translations:no_answer_unknown')
            : !answered
            ? t('translations:hand_back_no_connection')
            : notYours
            ? t('translations:hand_back_not_yours')
            : serverMessage(error) ?? t('translations:hand_back_failed'),
      });
    },
    [t],
  );

  const send = useCallback(
    async (order: Order) => {
      if (sendingRef.current) {
        return;
      }
      sendingRef.current = true;
      setHandingBackId(order.id);
      // A held arrival (spec 0021, AC-12) is not released while this runs.
      startHandBack(order.id);
      // What follows a hand back that landed: run after the server's yes, and after a lost answer the check below
      // shows landed (row 208).
      const finishHandedBack = async () => {
        // The order is no longer this rider's: none of its steps may go out,
        // and its held arrival (if any) is dropped with them.
        if (courierId) {
          await dropWaitingSteps(courierId, order.id).catch(error =>
            console.log('Could not drop the handed back job steps', error),
          );
          await dropHeldArrival(courierId, order.id).catch(error =>
            console.log('Could not drop the held arrival', error),
          );
        }
        // The job leaves home now, not when the refetch lands.
        queryClient.setQueryData<Order[]>([QueryKeys.inProgressOrders], jobs =>
          jobs?.filter(job => job.id !== order.id),
        );
        queryClient.invalidateQueries({ queryKey: [QueryKeys.newOrders] });
      };
      try {
        await services.orderService.handBack(order.id);
        await finishHandedBack();
      } catch (error) {
        // The message only: the whole error would print the rider's token.
        console.log('Could not hand the order back', (error as Error)?.message);
        // No answer: the hand back may have landed anyway (row 208), so ask before saying it failed.
        const outcome = gotNoAnswer(error)
          ? await checkAfterNoAnswer(order.id)
          : null;
        if (outcome === 'LANDED') {
          await finishHandedBack();
        } else {
          alertFailure(error, outcome);
        }
      } finally {
        endHandBack(order.id);
        sendingRef.current = false;
        setHandingBackId(null);
      }
      // Either way the server has the last word on the jobs.
      await queryClient.invalidateQueries({
        queryKey: [QueryKeys.inProgressOrders],
      });
    },
    [alertFailure, courierId, queryClient],
  );

  // Asks first; nothing is sent unless the rider confirms. `name` says which of two orders it is (row 362).
  const handBack = useCallback(
    (order: Order, name?: string) => {
      if (handingBackId) {
        return;
      }
      showDialog({
        title: t('translations:hand_back_confirm_title'),
        body: [name, t('translations:hand_back_confirm_body')]
          .filter(Boolean)
          .join('\n'),
        buttons: [
          {
            text: t('translations:hand_back_confirm'),
            tone: 'destructive',
            onPress: () => {
              send(order);
            },
          },
          { text: t('translations:hand_back_cancel'), tone: 'cancel' },
        ],
      });
    },
    [handingBackId, send, t],
  );

  return { handBack, handingBackId };
};
