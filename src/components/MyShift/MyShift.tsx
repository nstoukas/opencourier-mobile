import React from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, ButtonType } from '@app/components/Button/Button';
import { Tag } from '@app/components/Tag/Tag';
import { toAppLanguage } from '@app/localization/appLanguage';
import { whenText } from '@app/localization/serverText';
import { BookingAction, MyShiftBooking } from '@app/services/shifts/shiftsApi';
import { pageStyles } from '@app/styles/page';
import { color, space, typeScale } from '@app/styles/theme';
import { dayLabel } from '@app/utilities/dateLabels';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { shiftHours } from '@app/utilities/shiftStrip';

// "Πέμπτη 24 Δεκ, 17:00 – 23:00"
export const shiftName = (booking: MyShiftBooking): string =>
  `${dayLabel(booking.date)}, ${shiftHours(booking)}`;

// Until when it can be dropped, in the rider's language from its ISO time, else the server's own text.
const dropUntilWords = (booking: MyShiftBooking, language: string): string => {
  const ms = Date.parse(booking.dropUntil);
  return Number.isNaN(ms)
    ? booking.dropUntilText
    : whenText(ms, toAppLanguage(language));
};

type Props = {
  booking: MyShiftBooking;
  // The co-op is answering something: no button works meanwhile.
  busy: boolean;
  // What was asked of this very shift, so its button spins.
  asked: BookingAction | null;
  onAsk: (action: BookingAction) => void;
};

// Spec 0092 (AC-1): one of the rider's own shifts and what they can do with it.
export const MyShift = ({ booking, busy, asked, onAsk }: Props) => {
  const { t, i18n } = useTranslation();
  const { fontScale } = useWindowDimensions();
  const button = (action: BookingAction, title: string) => (
    <Button
      type={ButtonType.white}
      title={title}
      accessibilityLabel={`${title}, ${shiftName(booking)}`}
      onPress={() => onAsk(action)}
      disabled={busy}
      isLoading={asked === action}
      style={fontScale > 1.3 ? undefined : styles.share}
    />
  );
  return (
    <View style={styles.shift} testID={`my-shift-${booking.id}`}>
      <Text style={styles.name}>{withRoomForAccent(shiftName(booking))}</Text>
      {booking.swapOfferedAt ? (
        <Text style={pageStyles.body}>
          {t('translations:shift_swap_offered')}
        </Text>
      ) : (
        <>
          <Tag tone="green" text={t('translations:shift_booked')} />
          <Text style={pageStyles.body}>
            {t('translations:shift_drop_until', {
              until: dropUntilWords(booking, i18n.language),
            })}
          </Text>
        </>
      )}
      <View style={fontScale > 1.3 ? styles.column : styles.row}>
        {button('drop', t('translations:shift_drop'))}
        {booking.swapOfferedAt
          ? button('swap/withdraw', t('translations:shift_swap_withdraw'))
          : booking.slotRemoved
          ? null
          : button('swap', t('translations:shift_swap_offer'))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  shift: {
    gap: space['2'],
    paddingBottom: space['4'],
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  name: {
    ...typeScale.h3,
    color: color.foreground,
  },
  row: {
    flexDirection: 'row',
    gap: space['3'],
    marginTop: space['1'],
  },
  column: {
    gap: space['2'],
    marginTop: space['1'],
  },
  share: {
    flex: 1,
  },
});
