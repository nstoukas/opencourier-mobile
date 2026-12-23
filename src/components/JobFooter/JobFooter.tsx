import React, { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BagIcon } from 'phosphor-react-native/src/icons/Bag';
import { CheckIcon } from 'phosphor-react-native/src/icons/Check';
import { CloudArrowUpIcon } from 'phosphor-react-native/src/icons/CloudArrowUp';
import { OrderStatus } from '@app/types/enums';
import { Button, ButtonType } from '@app/components/Button/Button';
import ButtonSwipe from '@app/components/ButtonSwipe/ButtonSwipe';
import { Icon } from '@app/components/Icon/Icon';
import {
  JobActionProps,
  useTimedJobActions,
} from '@app/components/JobFooter/useJobActions';
import useOrder from '@app/hooks/useOrder';
import { isSplitOpen } from '@app/utilities/splitRequest';
import { isJobOver } from '@app/utilities/jobContact';
import { cardStageOf } from '@app/utilities/jobCard';
import { color, space, typeScale } from '@app/styles/theme';

// The job panel's pinned part (specs 0021 and 0086), outside what scrolls: the swipe is always in the same
// place, "Picked up" before the pickup and "Delivered" after. Above it, what waits for signal and an action
// open only for a while. A swipe only queues steps in the outbox (spec 0009), so it never waits for the network.
export const JobFooter = (props: JobActionProps) => {
  const { order, leavingWait } = props;
  const { t } = useTranslation();
  const { pickedUp, delivered } = useOrder();
  const timed = useTimedJobActions(props);
  const atPickup = cardStageOf(order.status) === 'pickup';

  // After a swipe's steps are queued, draw the swipe fresh (a new key): when the
  // status moved the key changes anyway; when the step was refused, this brings
  // the knob back to the start (spec 0018).
  const [attempt, setAttempt] = useState(0);
  const swipeKey = `${order.id}-${order.status}-${attempt}`;
  // A screen reader's second double tap must not queue the step again.
  const queueing = useRef(false);
  const onSwiped = async (didSwipe: boolean) => {
    if (!didSwipe || queueing.current) {
      return;
    }
    queueing.current = true;
    try {
      await (atPickup ? pickedUp(order) : delivered(order));
    } finally {
      queueing.current = false;
      setAttempt(a => a + 1);
    }
  };

  return (
    <View style={styles.footer} testID="job-footer">
      {order.waitingToSend ? (
        <View style={styles.waiting} accessible accessibilityRole="text">
          <Icon icon={CloudArrowUpIcon} size={20} tone="muted-foreground" />
          <Text style={styles.waitingText}>
            {order.status === OrderStatus.dropped_off
              ? t('translations:delivered_waiting_to_send')
              : t('translations:waiting_to_send')}
          </Text>
        </View>
      ) : null}
      {timed.map(action => (
        <View key={action.key} testID={`job-action-${action.key}`}>
          <Button
            type={ButtonType.white}
            icon={action.icon}
            title={action.label}
            textStyle={
              action.tone === 'destructive' ? styles.destructive : undefined
            }
            disabled={action.disabled}
            onPress={action.onPress}
          />
        </View>
      ))}
      {isJobOver(order.status) ? null : (
        <ButtonSwipe
          key={swipeKey}
          isSwiped={false}
          onSwiped={onSwiped}
          enabled={!leavingWait && !isSplitOpen(order)}
          icon={atPickup ? BagIcon : CheckIcon}
          title={
            atPickup
              ? t('translations:swipe_picked_up')
              : t('translations:swipe_delivered')
          }
          isLoading={false}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  footer: {
    paddingHorizontal: space['4'],
    paddingTop: space['2'],
    gap: space['2'],
  },
  waiting: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['2'],
  },
  waitingText: {
    ...typeScale['body-sm'],
    color: color.foreground,
    flexShrink: 1,
  },
  destructive: {
    color: color.destructive,
  },
});
