import React, { useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ChatTextIcon } from 'phosphor-react-native/src/icons/ChatText';
import { ListChecksIcon } from 'phosphor-react-native/src/icons/ListChecks';
import { NavigationArrowIcon } from 'phosphor-react-native/src/icons/NavigationArrow';
import { PhoneIcon } from 'phosphor-react-native/src/icons/Phone';
import { NoteStop, Order } from '@app/types/types';
import { Button, ButtonType } from '@app/components/Button/Button';
import { JobActionsButton } from '@app/components/JobActionsButton/JobActionsButton';
import { JobBoxes } from '@app/components/JobBoxes/JobBoxes';
import { JobEditedLine } from '@app/components/JobEditedLine/JobEditedLine';
import {
  JobActionProps,
  useJobActionRows,
} from '@app/components/JobFooter/useJobActions';
import { JobItemsSheet } from '@app/components/JobItemsSheet/JobItemsSheet';
import {
  AddressNoteActions,
  JobNotesLine,
} from '@app/components/JobNotesLine/JobNotesLine';
import { JobSheet } from '@app/components/JobSheet/JobSheet';
import { ReadyLine } from '@app/components/ReadyLine/ReadyLine';
import { useHandBackCountdown } from '@app/hooks/useHandBack';
import { ARRIVAL_STEP } from '@app/utilities/arrival';
import { boxSizeLine } from '@app/utilities/boxSize';
import { dropoffPlaceOf, streetLineOf } from '@app/utilities/dropoffPlace';
import { hidesCustomerDetails } from '@app/utilities/handBackWindow';
import { itemsCountLine } from '@app/utilities/itemKinds';
import {
  cardStageOf,
  firstNameOf,
  notesFor,
  orderCodeOf,
} from '@app/utilities/jobCard';
import { CUSTOMER_SMS_PRESETS, isJobOver } from '@app/utilities/jobContact';
import { hasReachedStep } from '@app/utilities/jobSteps';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { legLine } from '@app/utilities/legs';
import { orderItemsOf } from '@app/utilities/orderItems';
import { LegFigures } from '@app/utilities/routeLegs';
import { color, space, typeScale } from '@app/styles/theme';

type Props = {
  order: Order;
  // Every handler of the job's actions; the panel draws some itself and leaves the rest to ⋯.
  jobActions: JobActionProps;
  onCallCustomer: (order: Order) => void;
  // Opens the phone's message app with one of the ready texts (row 72).
  onTextCustomer: (order: Order, body: string) => void;
  // Spec 0053: upvote, flag, add, edit and delete for the riders' notes on a stop. Left out, the
  // notes are plain text.
  addressNotesFor?: (order: Order, stop: NoteStop) => AddressNoteActions;
  // Spec 0018 (AC-7): each leg's km and minutes, from the co-op's route.
  toRestaurant?: LegFigures;
  toCustomer?: LegFigures;
  // Spec 0083 (AC-8): one of two orders carried together. The list of stops under the panel says where
  // each goes, so the panel leaves its drop off line out.
  isOneOfTwo?: boolean;
};

const joined = (parts: (string | undefined)[], separator = ' · '): string =>
  parts.filter(Boolean).join(separator);

const restaurantNameOf = (order: Order): string =>
  order.pickupBusinessName || order.pickupName || '';

const restaurantAddressOf = (order: Order): string =>
  order.pickupLocationFormattedAddress ??
  order.pickupLocation?.formattedAddress ??
  '';

// A number at the end of the street: "Ιάσονος 50", "50Α", "50-52". Not the day in "28ης Οκτωβρίου".
const ENDS_IN_NUMBER = /\s\d+([-/]\d+)?\s?[^\s\d]?$/;

// The street on its own, only when its number is with it, typed in it or in its own field: a number is never
// lost (spec 0086, AC-4). Otherwise the whole address.
const restaurantStreetOf = (order: Order): string => {
  const street = streetLineOf(order.pickupLocation);
  return ENDS_IN_NUMBER.test(street)
    ? street
    : restaurantAddressOf(order) || restaurantNameOf(order);
};

const Title = ({ children }: { children: string }) => (
  <Text style={styles.title} accessibilityRole="header" testID="job-title">
    {withRoomForAccent(children)}
  </Text>
);

// A line of the panel, or nothing when it is empty. No line limit: only the notes line is ever cut.
const Line = ({
  children,
  strong,
  testID,
}: {
  children: string;
  strong?: boolean;
  testID?: string;
}) =>
  children ? (
    <Text style={strong ? styles.strong : styles.line} testID={testID}>
      {withRoomForAccent(children)}
    </Text>
  ) : null;

// The held job's panel (specs 0021 and 0086): one stop at a time, the thing the rider needs there as the
// title. On the way to the restaurant its street, at the counter the order code, after the pickup the
// customer. The swipe is not here: it sits in the pinned footer (`JobFooter`), so it never scrolls away.
export const InProgressCell = ({
  order,
  jobActions,
  onCallCustomer,
  onTextCustomer,
  addressNotesFor,
  toRestaurant,
  toCustomer,
  isOneOfTwo = false,
}: Props) => {
  const { t } = useTranslation();
  const [sheet, setSheet] = useState<'items' | 'messages' | null>(null);
  // With large letters two worded buttons do not fit side by side (AC-21).
  const largeLetters = useWindowDimensions().fontScale > 1.3;

  const stage = cardStageOf(order.status);
  const beforePickup = stage === 'pickup';
  const jobOver = isJobOver(order.status);
  const arrived = hasReachedStep(order.status, ARRIVAL_STEP[stage]);

  // Drawn again each second while the free hand back window is open, so the
  // customer's first name appears the moment it ends (decision 71.10).
  useHandBackCountdown(order.handBackUntilOnPhone);
  const hideCustomer = hidesCustomerDetails(order, Date.now());

  const items = orderItemsOf(order.orderItems);
  const hasItems = beforePickup && items.length > 0;
  const itemsLine = itemsCountLine(items, t);
  // No way to contact anyone once the job is over (row 72). The customer's number only comes while the
  // rider holds the delivery (row 33).
  const canReachCustomer =
    !beforePickup && !!order.dropoffPhoneNumber && !jobOver;
  const showItems = hasItems && arrived;
  // At the counter and at the door Navigate moves to ⋯, unless nothing else would stand beside it.
  const showNavigate =
    !jobOver && (!arrived || (!showItems && !canReachCustomer));

  const rows = useJobActionRows({
    ...jobActions,
    navigateShown: showNavigate,
    onItems: hasItems && !arrived ? () => setSheet('items') : undefined,
    itemsLine,
  });

  const distance = (leg?: LegFigures): string =>
    leg
      ? t('translations:distance_and_time', { ...leg, count: leg.minutes })
      : '';
  const firstName = hideCustomer ? '' : firstNameOf(order.dropoffName);
  const code = joined(
    [
      `#${orderCodeOf(order.id)}`,
      firstName && t('translations:order_for', { name: firstName }),
    ],
    ' ',
  );
  const leg = legLine(order, t);
  const sizeAndLeg = joined([boxSizeLine(order.boxSize, t), leg]);
  // Spec 0083 (AC-8): while the order can still be handed back for free, where it goes.
  const place = hideCustomer && !isOneOfTwo ? dropoffPlaceOf(order) : '';

  const toRestaurantPanel = () => (
    <View>
      <Text style={styles.muted}>{t('translations:to_restaurant')}</Text>
      <Title>{restaurantStreetOf(order)}</Title>
      <Line>{joined([restaurantNameOf(order), distance(toRestaurant)])}</Line>
      <Text style={styles.line} testID="job-order-code">
        <Text style={styles.strong}>{code}</Text>
        {sizeAndLeg && ` · ${sizeAndLeg}`}
      </Text>
      <ReadyLine
        foodReadyAt={order.foodReadyAt}
        readyAtOnPhone={order.readyAtOnPhone}
      />
      <Line testID="job-dropoff-place">
        {place &&
          joined([
            t('translations:job_dropoff_place', { place }),
            distance(toCustomer),
          ])}
      </Line>
    </View>
  );

  const atRestaurantPanel = () => (
    <View>
      <Title>{code}</Title>
      <Line>
        {joined([restaurantNameOf(order), restaurantAddressOf(order)])}
      </Line>
      <Line testID="job-size">{sizeAndLeg}</Line>
    </View>
  );

  const customerPanel = () => {
    const address =
      order.dropoffLocationFormattedAddress ??
      order.dropoffLocation?.formattedAddress ??
      '';
    // Row 142 review: the server sends the name only while the rider holds the job.
    const name = order.dropoffName ?? '';
    return (
      <View>
        <Title>{name || address}</Title>
        <Line strong testID="job-address">
          {name && address}
        </Line>
        <Line testID="job-floor-bell">
          {joined([
            order.dropoffFloor
              ? t('translations:dropoff_floor', { floor: order.dropoffFloor })
              : '',
            order.dropoffDoorbell
              ? t('translations:dropoff_doorbell', {
                  doorbell: order.dropoffDoorbell,
                })
              : '',
          ])}
        </Line>
        <Line testID="job-leg">{leg}</Line>
        <Line testID="job-distance">{arrived ? '' : distance(toCustomer)}</Line>
        <Line>{jobActions.movingPin ? t('translations:pin_reading') : ''}</Line>
      </View>
    );
  };

  const words = () => {
    if (!beforePickup) {
      return customerPanel();
    }
    return arrived ? atRestaurantPanel() : toRestaurantPanel();
  };

  const more = <JobActionsButton actions={rows} />;
  const { onNavigate } = jobActions;
  const navigate = showNavigate && onNavigate && (
    <Button
      style={canReachCustomer ? undefined : styles.fill}
      icon={NavigationArrowIcon}
      title={t('translations:navigate')}
      onPress={() => onNavigate(order)}
    />
  );
  const call = (
    <Button
      style={largeLetters ? undefined : styles.fill}
      type={ButtonType.white}
      icon={PhoneIcon}
      title={t('translations:job_call')}
      accessibilityLabel={t('translations:call_customer')}
      onPress={() => onCallCustomer(order)}
    />
  );
  // One row of buttons with ⋯ at its end; what does not fit beside ⋯ stands above.
  const buttons = () => (
    <>
      {canReachCustomer && navigate}
      {canReachCustomer && largeLetters && call}
      <View style={styles.row}>
        {!canReachCustomer && navigate}
        {showItems && (
          <Button
            style={styles.fill}
            type={ButtonType.white}
            icon={ListChecksIcon}
            // At large letters the whole line would be cut; the list says the rest.
            title={
              largeLetters
                ? t('translations:items_count', { count: items.length })
                : itemsLine
            }
            accessibilityLabel={itemsLine}
            onPress={() => setSheet('items')}
          />
        )}
        {canReachCustomer && !largeLetters && call}
        {canReachCustomer && (
          <Button
            style={styles.fill}
            type={ButtonType.white}
            icon={ChatTextIcon}
            title={t('translations:job_message')}
            accessibilityLabel={t('translations:text_customer')}
            onPress={() => setSheet('messages')}
          />
        )}
        {more}
      </View>
    </>
  );

  // Spec 0053 (AC-2): notes can be added and voted on only while the rider holds the job.
  const addressNotes = jobOver
    ? undefined
    : addressNotesFor?.(order, beforePickup ? 'PICKUP' : 'DROPOFF');

  return (
    <View style={styles.panel} testID={`job-card-${stage}`}>
      {words()}
      <JobBoxes order={order} />
      <JobEditedLine deliveryId={order.id} />
      <JobNotesLine
        notes={notesFor(order, stage)}
        addressNotes={addressNotes}
      />
      {jobOver ? null : buttons()}
      <JobItemsSheet
        deliveryId={order.id}
        items={items}
        visible={sheet === 'items' && hasItems}
        onClose={() => setSheet(null)}
      />
      <JobSheet
        visible={sheet === 'messages' && canReachCustomer}
        title={t('translations:text_customer_title')}
        onClose={() => setSheet(null)}
        testID="job-messages-sheet">
        <View style={styles.messages}>
          {CUSTOMER_SMS_PRESETS.map(preset => (
            <Button
              key={preset.key}
              type={ButtonType.white}
              title={t(`translations:${preset.key}`)}
              onPress={() => {
                setSheet(null);
                onTextCustomer(order, preset.body);
              }}
            />
          ))}
        </View>
      </JobSheet>
    </View>
  );
};

const styles = StyleSheet.create({
  panel: {
    paddingHorizontal: space['4'],
    gap: space['3'],
  },
  title: {
    ...typeScale.h2,
    color: color.foreground,
  },
  strong: {
    ...typeScale.h4,
    color: color.foreground,
  },
  line: {
    ...typeScale.body,
    color: color.foreground,
  },
  muted: {
    ...typeScale.body,
    color: color['muted-foreground'],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: space['2'],
  },
  // Takes the width ⋯ leaves.
  fill: {
    flex: 1,
  },
  messages: {
    paddingTop: space['4'],
    gap: space['3'],
  },
});
