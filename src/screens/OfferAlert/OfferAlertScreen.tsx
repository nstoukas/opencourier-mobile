// The offer screen an alert opens (row 58, spec 0003, AC-4, AC-5).
//
// Drawn by OfferAlertActivity, on its own: no navigator, no login check, no
// data fetch. Everything on it comes from the alert's own data, so it shows
// at once, even over the lock screen with no network. It only holds the offer
// card's facts (AC-10), never the customer's details.
//
// Accept and Decline here go through the same `answerOffer` as the alert's
// buttons, so an offer is answered at most once from this phone.

import React, { useEffect, useRef, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import notifee from '@notifee/react-native';
import { useTranslation } from 'react-i18next';
import { Colors } from '@app/styles/colors';
import { queryClient } from '@app/services/queryClient';
import { QueryKeys } from '@app/utilities/queryKeys';
import {
  fromNotificationData,
  StoredOfferAlert,
} from '@app/services/offerPush/offerMessage';
import {
  displayedOfferAlerts,
  offerAlertLineList,
  payText,
} from '@app/services/offerPush/offerAlert';
import { answerOffer, OfferAnswer } from '@app/services/offerPush/answerOffer';
import {
  closeAlertScreen,
  onAlertScreenReopened,
  openAppFromAlert,
} from '@app/services/offerPush/phone';
import { control, radius, typeScale } from '@app/styles/theme';

// Which offer to show: the alert that reopened this screen (by its id), or
// the alert notifee says opened it, or else the newest offer alert on display.
// Only an offer whose alert is still on display counts. notifee also keeps a
// button press (Accept or Decline in the notification shade, which opens no
// screen) as the "initial" notification, and hands it to the next screen that
// asks, long after that offer was answered or ended.
const findOffer = async (
  notificationId: string | null = null,
): Promise<StoredOfferAlert | null> => {
  // Android can add a summary of its own (it groups an app's notifications)
  // on the same channel, with no offer data: only real offer alerts count.
  const displayed = (await displayedOfferAlerts())
    .map(alert => fromNotificationData(alert.data))
    // `offer is StoredOfferAlert` tells TypeScript the kept items are never
    // null, so the list's type loses its `| null`.
    .filter((offer): offer is StoredOfferAlert => offer !== null);
  const onDisplay = (deliveryId: string) =>
    displayed.find(offer => offer.deliveryId === deliveryId) ?? null;

  // Read even when the id is known, so an old one is not left for later.
  const initial = await notifee.getInitialNotification().catch(() => null);
  if (notificationId !== null) {
    // Null when that alert is gone already (the offer ended, or was answered).
    return onDisplay(notificationId);
  }
  const fromInitial = fromNotificationData(initial?.notification.data);
  const opened =
    fromInitial === null ? null : onDisplay(fromInitial.deliveryId);
  return opened ?? displayed[displayed.length - 1] ?? null;
};

// How often the screen redraws its countdown and checks the alert is still up.
const TICK_MS = 1000;

export const OfferAlertScreen = () => {
  const { t } = useTranslation();
  // `undefined` while looking, `null` when there is no offer (it ended).
  const [offer, setOffer] = useState<StoredOfferAlert | null | undefined>(
    undefined,
  );
  const [now, setNow] = useState(Date.now());
  const [sending, setSending] = useState(false);
  // Read inside the timer below, which keeps its first render's values.
  const offerRef = useRef<StoredOfferAlert | null | undefined>(undefined);
  offerRef.current = offer;
  const sendingRef = useRef(false);
  sendingRef.current = sending;

  useEffect(() => {
    const show = (notificationId: string | null) => {
      findOffer(notificationId).then(found => {
        setSending(false);
        setOffer(found);
      });
      // The app, if it is open behind this screen, fetches its offers now.
      queryClient.invalidateQueries({ queryKey: [QueryKeys.newOrders] });
    };
    show(null);
    // Android reuses this screen for the next alert that opens it (the rider
    // pressed Home on it, or a second offer came): show that alert's offer.
    return onAlertScreenReopened(show);
  }, []);

  // Every second: redraw the countdown, and notice when the alert is gone
  // (the offer ended, or was answered from the app or another phone).
  useEffect(() => {
    const timer = setInterval(async () => {
      setNow(Date.now());
      const shown = offerRef.current;
      // While an answer is on its way its alert is already gone (the ring
      // stops at the tap); that is not the offer ending.
      if (!shown || sendingRef.current) {
        return;
      }
      const displayed = await displayedOfferAlerts();
      if (!displayed.some(alert => alert.notificationId === shown.deliveryId)) {
        setOffer(null);
      }
    }, TICK_MS);
    return () => clearInterval(timer);
  }, []);

  const answer = async (choice: OfferAnswer) => {
    if (!offer || sending) {
      return;
    }
    setSending(true);
    // Whatever the outcome, this screen's work is done: a notice explains a
    // failure, and the app still lists an offer it could not answer.
    await answerOffer(offer, choice);
    closeAlertScreen();
  };

  if (offer === undefined) {
    return <ScreenSafeArea style={styles.container} />;
  }

  if (offer === null) {
    return (
      <ScreenSafeArea style={styles.container}>
        <View style={styles.card}>
          <Text style={styles.title}>{t('translations:offer_has_ended')}</Text>
        </View>
        <TouchableOpacity style={styles.secondary} onPress={closeAlertScreen}>
          <Text style={styles.secondaryText}>
            {t('translations:offer_alert_close')}
          </Text>
        </TouchableOpacity>
      </ScreenSafeArea>
    );
  }

  const lines = offerAlertLineList(offer);
  const secondsLeft =
    offer.deadlineAt === null
      ? null
      : Math.max(0, Math.ceil((offer.deadlineAt - now) / 1000));

  return (
    // Every edge: at a large font the buttons reach the bottom, where Android's own bar is.
    <ScreenSafeArea
      style={styles.container}
      edges={['top', 'right', 'bottom', 'left']}>
      {/* Row 287: at a large font the offer's facts scroll inside their card, so Accept and Decline
          stay on the screen without scrolling. The bar stays drawn while there is more to read:
          Android otherwise hides it, and a cut card looks complete. */}
      <ScrollView
        style={styles.offerCard}
        persistentScrollbar
        contentContainerStyle={styles.offerCardContent}
        testID="offer-alert-card">
        <Text style={styles.pay}>{payText(offer)}</Text>
        {/* The card's lines in the card's order (row 100); unknown ones left out. */}
        {lines.map(line => (
          <Text key={line} style={styles.summary}>
            {line}
          </Text>
        ))}
        <Text style={styles.time}>
          {secondsLeft === null
            ? t('translations:offer_alert_no_deadline')
            : t('translations:offer_alert_time_left', {
                seconds: secondsLeft,
              })}
        </Text>
      </ScrollView>
      <TouchableOpacity
        style={[styles.button, styles.accept]}
        disabled={sending}
        onPress={() => answer('accept')}>
        <Text style={styles.buttonText}>{t('translations:accept')}</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.button, styles.decline]}
        disabled={sending}
        onPress={() => answer('decline')}>
        <Text style={styles.buttonText}>{t('translations:decline')}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.secondary} onPress={openAppFromAlert}>
        <Text style={styles.secondaryText}>
          {t('translations:offer_alert_open_app')}
        </Text>
      </TouchableOpacity>
    </ScreenSafeArea>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.black6,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  card: {
    backgroundColor: Colors.white,
    borderRadius: radius['2xl'],
    padding: 24,
    marginBottom: 32,
  },
  // The same card, as tall as its words and no taller (`flexGrow: 0`), and it gives way to the
  // buttons below when there is no room for both (`flexShrink: 1`).
  offerCard: {
    backgroundColor: Colors.white,
    borderRadius: radius['2xl'],
    marginBottom: 32,
    flexGrow: 0,
    flexShrink: 1,
  },
  offerCardContent: {
    padding: 24,
  },
  pay: {
    fontSize: typeScale.amount.fontSize,
    fontWeight: '700',
    color: Colors.black6,
  },
  title: {
    fontSize: typeScale.h2.fontSize,
    fontWeight: '600',
    color: Colors.black6,
  },
  summary: {
    fontSize: typeScale.h3.fontSize,
    marginTop: 12,
    color: Colors.black1,
  },
  time: {
    fontSize: typeScale.h3.fontSize,
    marginTop: 16,
    color: Colors.gray13,
  },
  button: {
    // The offer's Accept and Decline: the design system's offer size (spec 0007).
    height: control.offer,
    borderRadius: radius.full,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  accept: {
    backgroundColor: Colors.green2,
  },
  decline: {
    backgroundColor: Colors.red7,
  },
  buttonText: {
    color: Colors.white,
    fontSize: typeScale.h2.fontSize,
    fontWeight: '700',
  },
  secondary: {
    // At least a thumb's height, and taller when large letters take two lines.
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryText: {
    color: Colors.white,
    fontSize: typeScale.h3.fontSize,
    textDecorationLine: 'underline',
    textAlign: 'center',
  },
});
