// Accept or decline an offer from its alert (row 58, spec 0003, AC-5).
//
// This can run with no screen at all: Android wakes the app's JavaScript just
// to handle a button press on a locked phone. So it relies on nothing the
// screens set up. It reads the login from storage itself and builds
// its own HTTP client on the co-op's address, which the build fixes (`apiUrl`,
// row 17, spec 0039), so it works even before the app's startup gate has run.
//
// It sends exactly what the app's own Accept and Decline send
// (`orderService.acceptOrder` and `declineOrder`). The rider's own tap is the
// only thing that answers: nothing here answers on a timer or by itself.

import { clearAnswerProblemOf } from '@app/services/offerAnswerResult';
import axios from 'axios';
import i18next from 'i18next';
import {
  isDispatchNoLongerNeeded,
  isOfferEndedError,
} from '@app/services/orderService';
import { queryClient } from '@app/services/queryClient';
import { runUpgradeGate } from '@app/services/upgradeGate';
import { apiUrl } from '@app/utilities/config';
import { QueryKeys } from '@app/utilities/queryKeys';
import {
  loadAnsweredOffers,
  markDeclineFailed,
  markOfferAnswered,
  offerKeyOf,
  unmarkOfferAnswered,
} from './answeredOffers';
import { cancelOfferAlert, showOfferNotice } from './offerAlert';
import { installSessionRefresh } from '@app/services/session';
import { readSession } from '@app/services/sessionStore';
import { StoredOfferAlert } from './offerMessage';

export type OfferAnswer = 'accept' | 'decline';

// What happened, for whoever called (the offer screen closes on any of them).
export type AnswerOutcome = 'sent' | 'already-answered' | 'ended' | 'failed';

const REQUEST_TIMEOUT_MS = 10000;

export const answerOffer = async (
  offer: Pick<StoredOfferAlert, 'deliveryId' | 'offeredAt'>,
  answer: OfferAnswer,
): Promise<AnswerOutcome> => {
  // The alert goes at once, so the ring stops the moment the rider taps.
  await cancelOfferAlert(offer.deliveryId);

  // At most one answer per offer from this phone, whether it came from this
  // button or from a tap in the app (the server is the real guarantee).
  await loadAnsweredOffers();
  const key = offerKeyOf(offer.deliveryId, offer.offeredAt);
  // The app may still show why an earlier answer to this offer failed (spec 0085, AC-9).
  clearAnswerProblemOf([key]);
  if (!markOfferAnswered(key)) {
    return 'already-answered';
  }

  // An offer can be answered from its alert before the app has ever started on this build. The
  // upgrade gate runs first, so a login saved for another server is forgotten instead of being sent
  // here, where it would be refused and end in a "session ended" alert (review of 2026-11-19, AC-3).
  // Running it twice does nothing the second time.
  await runUpgradeGate();
  const baseURL = apiUrl;
  const session = await readSession();
  if (!baseURL || session.state === 'none') {
    // Logged out since the alert was posted: there is nobody to answer for.
    return 'failed';
  }

  // The answer did not get through. Let the rider try again from the app, which still lists the offer.
  const answerFailed = async (): Promise<AnswerOutcome> => {
    // Row 131: a Decline that failed is remembered, so the app never accepts
    // this offer by itself for a rider on auto accept; it shows it instead.
    if (answer === 'decline') {
      markDeclineFailed(key);
    }
    unmarkOfferAnswered(key);
    await showOfferNotice(
      offer,
      i18next.t('translations:offer_alert_answer_failed'),
    );
    refreshOpenApp();
    return 'failed';
  };

  if (session.state === 'unreadable') {
    // Somebody is signed in, but the phone can't unlock the login (spec 0118, AC-7). Nothing is deleted here: the app
    // deals with it when it opens.
    return answerFailed();
  }

  const api = axios.create({
    baseURL,
    timeout: REQUEST_TIMEOUT_MS,
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${session.accessToken}`,
    },
  });
  // An expired login is renewed here too, as in the app (row 66), so a tap on
  // a locked phone still answers after the access token has run out.
  installSessionRefresh(api);
  const path = `deliveries/${offer.deliveryId}`;

  try {
    if (answer === 'accept') {
      // A tap on the alert is the rider's own: never `automatic` (spec 0020,
      // AC-11), so the body stays empty.
      await api.post(`${path}/accept`, {});
      // As in the app's acceptOrder (AC-10): a 409 CANT_UPDATE_DELIVERY_STATUS
      // or a 404 here means nothing is left to do (a hand back landed in between).
      await api
        .post(`${path}/mark-as-dispatched`, {})
        .catch((error: unknown) => {
          if (!isDispatchNoLongerNeeded(error)) {
            throw error;
          }
        });
    } else {
      await api.post(`${path}/reject`, {});
    }
    refreshOpenApp();
    return 'sent';
  } catch (error) {
    if (isOfferEndedError(error)) {
      // 409: the offer had already ended (expired, moved, rider Offline).
      // Nothing more is sent; one short notice says why the alert went.
      await showOfferNotice(offer, i18next.t('translations:offer_has_ended'));
      refreshOpenApp();
      return 'ended';
    }
    // No network, for example.
    return answerFailed();
  }
};

// If the app is open behind the alert, its lists catch up now. With no app
// open the cache is empty and this does nothing.
const refreshOpenApp = () => {
  queryClient.invalidateQueries({ queryKey: [QueryKeys.newOrders] });
  queryClient.invalidateQueries({ queryKey: [QueryKeys.inProgressOrders] });
};
