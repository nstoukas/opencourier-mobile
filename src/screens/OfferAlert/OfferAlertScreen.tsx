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
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, ButtonType } from '@app/components/Button/Button';
import { OfferTimer } from '@app/components/OfferPanel/OfferTimer';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import notifee from '@notifee/react-native';
import { useTranslation } from 'react-i18next';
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
import { color, space, typeScale } from '@app/styles/theme';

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

// How often the screen checks the alert is still up.
const TICK_MS = 1000;

export const OfferAlertScreen = () => {
  const { t } = useTranslation();
  // `undefined` while looking, `null` when there is no offer (it ended).
  const [offer, setOffer] = useState<StoredOfferAlert | null | undefined>(
    undefined,
  );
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

  // Every second: notice when the alert is gone
  // (the offer ended, or was answered from the app or another phone).
  useEffect(() => {
    const timer = setInterval(async () => {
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
      <ScreenSafeArea
        style={styles.container}
        edges={['top', 'right', 'bottom', 'left']}>
        <View style={styles.center}>
          <Text style={styles.title}>{t('translations:offer_has_ended')}</Text>
        </View>
        <Button
          type={ButtonType.white}
          title={t('translations:offer_alert_close')}
          onPress={closeAlertScreen}
        />
      </ScreenSafeArea>
    );
  }

  const millisLeft =
    offer.deadlineAt === null
      ? null
      : Math.max(0, offer.deadlineAt - Date.now());

  return (
    // Every edge: at a large font the buttons reach the bottom, where Android's own bar is.
    <ScreenSafeArea
      style={styles.container}
      edges={['top', 'right', 'bottom', 'left']}>
      {/* Row 287: at a large font the offer's facts scroll, so Accept and Decline stay on the screen
          without scrolling. The bar stays drawn while there is more to read: Android otherwise hides
          it, and cut words look complete. */}
      <ScrollView
        style={styles.facts}
        persistentScrollbar
        contentContainerStyle={styles.center}
        testID="offer-alert-card">
        <Text style={styles.kicker}>{t('translations:offer_alert_new')}</Text>
        <Text style={styles.pay} maxFontSizeMultiplier={1.6}>
          {payText(offer)}
        </Text>
        {/* The card's lines in the card's order (row 100); unknown ones left out. */}
        {offerAlertLineList(offer).map(line => (
          <Text key={line} style={styles.summary}>
            {line}
          </Text>
        ))}
      </ScrollView>
      <View style={styles.answers}>
        {millisLeft === null ? (
          <Text style={styles.waiting}>
            {t('translations:offer_alert_no_deadline')}
          </Text>
        ) : (
          // The alert does not carry the whole countdown, so the bar starts full. The `key` starts it
          // again when Android reuses this screen for the next offer (spec 0085, AC-12).
          <OfferTimer
            key={`${offer.deliveryId}-${offer.deadlineAt}`}
            millisRemaining={millisLeft}
            totalMillis={millisLeft}
          />
        )}
        <Button
          type={ButtonType.green}
          title={t('translations:accept')}
          disabled={sending}
          style={styles.answer}
          onPress={() => answer('accept')}
        />
        <Button
          type={ButtonType.red}
          title={t('translations:decline')}
          disabled={sending}
          style={styles.answer}
          onPress={() => answer('decline')}
        />
        <Button
          type={ButtonType.white}
          title={t('translations:offer_alert_open_app')}
          onPress={openAppFromAlert}
        />
      </View>
    </ScreenSafeArea>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: color.background,
    padding: space['4'],
  },
  facts: {
    flex: 1,
  },
  // `flexGrow` lets short words stand in the middle and long ones scroll.
  center: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space['3'],
  },
  kicker: {
    ...typeScale.h3,
    color: color['muted-foreground'],
  },
  pay: {
    ...typeScale.amount,
    color: color.foreground,
  },
  title: {
    ...typeScale.h2,
    textAlign: 'center',
    color: color.foreground,
  },
  summary: {
    ...typeScale.h3,
    textAlign: 'center',
    color: color.foreground,
  },
  answers: {
    gap: space['3'],
    paddingTop: space['3'],
  },
  waiting: {
    ...typeScale.h4,
    color: color.foreground,
  },
  // Tall for a thumb on a phone that just rang. Not the offer panel's 100: three buttons share this.
  answer: {
    minHeight: 64,
  },
});
