import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CheckIcon } from 'phosphor-react-native/src/icons/Check';
import { XIcon } from 'phosphor-react-native/src/icons/X';
import { Order } from '@app/types/types';
import { HoldButton } from '../HoldButton/HoldButton';
import { color, control, space } from '@app/styles/theme';

// How long each answer must be held (row 135, operator 23 Nov). Accept is
// short, enough that a brush of the thumb cannot take an offer; Decline is
// longer, so an offer is never turned down by accident either.
export const ACCEPT_HOLD_MS = 200;
export const DECLINE_HOLD_MS = 1000;
// The answers appear where the tabs were: a tap that was meant for a tab must not answer an offer.
export const ANSWERS_DEAD_MS = 500;

type Props = {
  order: Order;
  // Accept's word ("Accept", "Accept both"), shown under the tick and read
  // out by a screen reader, and the screen reader's hint.
  acceptLabel: string;
  acceptHint: string;
  onAccept: (order: Order) => void;
  onDecline: (order: Order) => void;
};

// The two answers to an offer, side by side (row 135): Decline on the left,
// red with a white X and its word, held 1 s; Accept on the right, green with
// a white tick and its word, twice as wide, held 0.2 s. Home draws
// them in the panel's footer, outside its scrolling part, so both are always on
// screen without scrolling (row 134).
export const OfferAnswers = ({
  order,
  acceptLabel,
  acceptHint,
  onAccept,
  onDecline,
}: Props) => {
  const { t } = useTranslation();

  return (
    <View style={styles.pinned} testID="offer-answers">
      <View style={styles.row}>
        <HoldButton
          holdMs={DECLINE_HOLD_MS}
          deadMs={ANSWERS_DEAD_MS}
          onHeld={() => onDecline(order)}
          icon={XIcon}
          label={t('translations:decline')}
          tone="destructive"
          accessibilityLabel={t('translations:decline')}
          accessibilityHint={t('translations:decline_hold_hint')}
          testID="offer-decline"
          style={styles.decline}
        />
        <HoldButton
          holdMs={ACCEPT_HOLD_MS}
          deadMs={ANSWERS_DEAD_MS}
          onHeld={() => onAccept(order)}
          icon={CheckIcon}
          label={acceptLabel}
          hint={t('translations:accept_hold_word')}
          tone="success"
          accessibilityLabel={acceptLabel}
          accessibilityHint={acceptHint}
          testID="offer-accept"
          style={styles.accept}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  pinned: {
    paddingTop: space['3'],
    paddingHorizontal: space['4'],
    borderTopWidth: 1,
    borderTopColor: color.border,
  },
  row: {
    flexDirection: 'row',
    gap: space['2'],
  },
  // Both as tall as a thumb sized target (100 px): row 135, the height kept
  // from spec 0019.
  decline: {
    flex: 1,
    height: control.offer,
  },
  // About two thirds of the row (operator, 23 Nov).
  accept: {
    flex: 2,
    height: control.offer,
  },
});
