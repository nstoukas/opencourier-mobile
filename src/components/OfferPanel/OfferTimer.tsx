import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  Easing,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { color, radius, space, typeScale } from '@app/styles/theme';

type Props = {
  // Time left when this first draws; null when the offer has no deadline.
  millisRemaining: number | null;
  // The whole countdown length, for the share of the bar still left.
  totalMillis: number | null;
  // How long the offer has waited, said when there is no deadline (spec 0002, AC-4).
  millisWaited?: number | null;
};

const MINUTES_FROM_SECONDS = 120;
const URGENT_FROM_SECONDS = 15;

// Spec 0085 (AC-2): "Ends in 56 s" over a bar that shrinks to nothing at the deadline. At zero it only
// waits: the server ends the offer, the phone never answers by itself. Give it a `key` per offer.
export const OfferTimer = ({
  millisRemaining,
  totalMillis,
  millisWaited = null,
}: Props) => {
  const { t } = useTranslation();
  // A function given to `useState` runs once, so the end stays put however often the card is drawn.
  const [endsAt] = useState(() =>
    millisRemaining === null ? null : Date.now() + millisRemaining,
  );
  const [now, setNow] = useState(Date.now());
  const share = useRef(
    new Animated.Value(
      totalMillis && millisRemaining !== null
        ? Math.min(Math.max(millisRemaining / totalMillis, 0), 1)
        : 0,
    ),
  ).current;

  // The bar is as wide as its track and slides out to the left. Moving is something the phone's own drawing
  // thread can do alone (`useNativeDriver`), so the bar never holds up a press on Accept; a width it can't.
  const [trackWidth, setTrackWidth] = useState(0);

  useEffect(() => {
    if (endsAt === null) {
      return;
    }
    const timer = setInterval(() => setNow(Date.now()), 1000);
    // An even pace (spec 0019, AC-6): the share of the bar left is the share of the time left.
    const slide = () => {
      const left = Math.max(endsAt - Date.now(), 0);
      share.setValue(totalMillis ? Math.min(left / totalMillis, 1) : 0);
      Animated.timing(share, {
        toValue: 0,
        duration: left,
        easing: Easing.linear,
        useNativeDriver: true,
      }).start();
    };
    slide();
    // The drawing thread stands still while the app is not in front, and would count an offer that came then
    // from the moment the rider opens the app. So the bar starts again from the time really left.
    const appState = AppState.addEventListener('change', state => {
      if (state === 'active') {
        slide();
      }
    });
    return () => {
      clearInterval(timer);
      appState.remove();
      share.stopAnimation();
    };
  }, [endsAt, share, totalMillis]);

  if (endsAt === null) {
    if (millisWaited === null) {
      return null;
    }
    const minutes = Math.floor(millisWaited / 60000);
    return (
      <Text
        style={styles.words}
        maxFontSizeMultiplier={1.6}
        testID="offer-waiting">
        {minutes < 1
          ? t('translations:offer_waiting_just_now')
          : t('translations:offer_waiting_minutes', { minutes })}
      </Text>
    );
  }

  const seconds = Math.max(Math.ceil((endsAt - now) / 1000), 0);
  return (
    <View style={styles.box} testID="offer-timer">
      <Text style={styles.words} maxFontSizeMultiplier={1.6}>
        {seconds >= MINUTES_FROM_SECONDS
          ? t('translations:offer_ends_in_minutes', {
              minutes: Math.ceil(seconds / 60),
            })
          : t('translations:offer_ends_in_seconds', { seconds })}
      </Text>
      <View
        style={styles.track}
        onLayout={event => setTrackWidth(event.nativeEvent.layout.width)}>
        <Animated.View
          testID="offer-timer-bar"
          style={[
            styles.bar,
            {
              backgroundColor:
                color[seconds <= URGENT_FROM_SECONDS ? 'warning' : 'success'],
              width: trackWidth,
              transform: [
                {
                  translateX: share.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-trackWidth, 0],
                  }),
                },
              ],
            },
          ]}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  box: {
    gap: space['1'],
  },
  words: {
    ...typeScale.h4,
    fontVariant: ['tabular-nums'],
    color: color.foreground,
  },
  track: {
    height: 8,
    borderRadius: radius.full,
    overflow: 'hidden',
    backgroundColor: color.muted,
  },
  bar: {
    height: 8,
    borderRadius: radius.full,
  },
});
