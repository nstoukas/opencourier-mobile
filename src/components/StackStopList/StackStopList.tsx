import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Order, StackStop } from '@app/types/types';
import { Icon } from '@app/components/Icon/Icon';
import { HouseLineIcon } from 'phosphor-react-native/src/icons/HouseLine';
import { StorefrontIcon } from 'phosphor-react-native/src/icons/Storefront';
import { CheckIcon } from 'phosphor-react-native/src/icons/Check';
import { color, radius, space, typeScale } from '@app/styles/theme';
import { isStopDone } from '@app/utilities/stack';
import { dropoffPlaceOf } from '@app/utilities/dropoffPlace';

type Props = {
  // The stack's four stops in riding order (spec 0048, cross check 6).
  stops: StackStop[];
  // The two orders of the stack, to name each stop.
  orders: Order[];
  // An offer: no stop is done yet and none is "next".
  isOffer: boolean;
  // Row 81: an add on offer. Still an offer (no stop is "next"), but the
  // rider's current job may be picked up already, so its stops are ticked from
  // its status.
  addOn?: boolean;
};

// Where a stop is, in words a rider can read at a glance: the restaurant for a
// pickup; for a drop off, the area and the street (spec 0083, AC-5), the same
// words on an offer and on a held job. Never the customer's name, which the job
// card below shows for the stop that is next.
const placeOf = (stop: StackStop, order: Order | undefined): string => {
  if (!order) {
    return '';
  }
  return stop.stop === 'PICKUP'
    ? order.pickupBusinessName || order.pickupName || ''
    : dropoffPlaceOf(order);
};

// Spec 0048 (AC-10): a stack's stops in order, numbered 1 to 4 as on the map.
// On a job, the stops behind the rider are ticked and the next one is marked,
// so the rider always knows which order the card below is about.
export const StackStopList = ({
  stops,
  orders,
  isOffer,
  addOn = false,
}: Props) => {
  const { t } = useTranslation();
  const orderOf = (id: string) => orders.find(order => order.id === id);
  const done = (stop: StackStop) =>
    (!isOffer || addOn) &&
    isStopDone(stop, orderOf(stop.deliveryId)?.status ?? '');
  // The row's words: "Drop off · Κέντρο, Κωνσταντά 112", or only "Drop off" when
  // neither the area nor the street is known (spec 0083, AC-3).
  const wordsOf = (stop: StackStop): string => {
    const place = placeOf(stop, orderOf(stop.deliveryId));
    if (stop.stop === 'PICKUP') {
      return t('translations:stack_stop_pickup', { place });
    }
    return place === ''
      ? t('translations:stack_stop_dropoff_only')
      : t('translations:stack_stop_dropoff', { place });
  };
  const nextIndex = isOffer ? -1 : stops.findIndex(stop => !done(stop));

  return (
    <View
      style={[styles.list, !isOffer && styles.jobList]}
      testID="stack-stop-list">
      {stops.map((stop, index) => {
        const isDone = done(stop);
        const isNext = index === nextIndex;
        return (
          <View
            // A delivery has one stop of each kind, so its id and the kind make a stable key.
            key={`${stop.deliveryId}-${stop.stop}`}
            style={styles.row}
            testID={`stack-stop-${index + 1}`}
            accessibilityLabel={t(
              isDone
                ? 'translations:stack_stop_done_a11y'
                : 'translations:stack_stop_a11y',
              { number: index + 1 },
            )}>
            <View
              style={[
                styles.number,
                isNext && styles.numberNext,
                isDone && styles.numberDone,
              ]}>
              {isDone ? (
                <Icon icon={CheckIcon} size={14} tone="muted-foreground" />
              ) : (
                <Text
                  style={[styles.numberText, isNext && styles.numberTextNext]}>
                  {index + 1}
                </Text>
              )}
            </View>
            <View style={styles.kind}>
              <Icon
                icon={stop.stop === 'PICKUP' ? StorefrontIcon : HouseLineIcon}
                size={20}
                tone={isDone ? 'muted-foreground' : 'foreground'}
              />
            </View>
            <Text
              style={[styles.text, isDone && styles.textDone]}
              // A drop off wraps, so its street is never cut (spec 0083, AC-5).
              numberOfLines={stop.stop === 'PICKUP' ? 1 : undefined}>
              {wordsOf(stop)}
            </Text>
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  // Above a job card, lined up with the card's own content (the offer card
  // pads its own).
  jobList: {
    paddingHorizontal: space['4'],
    paddingTop: space['2'],
  },
  list: {
    gap: space['3'],
    marginBottom: space['3'],
  },
  row: {
    flexDirection: 'row',
    // The number stays beside the first line of a row that wraps.
    alignItems: 'flex-start',
    gap: space['2'],
  },
  // Centres the 20 px icon on the number.
  kind: {
    height: 28,
    justifyContent: 'center',
  },
  number: {
    width: 28,
    height: 28,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: color.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numberNext: {
    backgroundColor: color.primary,
    borderColor: color.primary,
  },
  numberDone: {
    backgroundColor: color.muted,
    borderColor: color.muted,
  },
  numberText: {
    ...typeScale.caption,
    color: color.foreground,
  },
  numberTextNext: {
    color: color['primary-foreground'],
  },
  text: {
    ...typeScale['body-sm'],
    color: color.foreground,
    flexShrink: 1,
    // Half of what the 28 px number has over a 20 px line: a one line row looks centred.
    marginTop: space['1'],
  },
  textDone: {
    color: color['muted-foreground'],
  },
});
