import React from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, ButtonType } from '@app/components/Button/Button';
import { Tag } from '@app/components/Tag/Tag';
import { toAppLanguage } from '@app/localization/appLanguage';
import { dayText } from '@app/localization/serverText';
import { BookingAction, MyShiftBooking } from '@app/services/shifts/shiftsApi';
import { pageStyles } from '@app/styles/page';
import { color, space, typeScale } from '@app/styles/theme';
import { dayLabel } from '@app/utilities/dateLabels';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { shiftHours } from '@app/utilities/shiftStrip';
import { coopClock } from '@app/utilities/timeWorked';

// "Πέμπτη 24 Δεκ, 17:00 – 23:00"
export const shiftName = (booking: MyShiftBooking): string =>
  `${dayLabel(booking.date)}, ${shiftHours(booking)}`;

// Until when it can be dropped, in the rider's language from its ISO time, else the server's own text. Always with
// its day, today included: the shift itself is often tomorrow's (row 379).
const dropUntilWords = (booking: MyShiftBooking, language: string): string => {
  const ms = Date.parse(booking.dropUntil);
  return Number.isNaN(ms)
    ? booking.dropUntilText
    : `${coopClock(ms)} ${dayText(ms, toAppLanguage(language))}`;
};

type Props = {
  booking: MyShiftBooking;
  // The server's time, whatever the phone's clock says.
  now: number;
  // The co-op is answering something: no button works meanwhile.
  busy: boolean;
  // What was asked of this very shift, so its button spins.
  asked: BookingAction | null;
  onAsk: (action: BookingAction) => void;
};

// Spec 0092 (AC-1): one of the rider's own shifts and what they can do with it. Spec 0111: on a date the co-op closed,
// only dropping it is left; the server gives such a booking until its start.
export const MyShift = ({ booking, now, busy, asked, onAsk }: Props) => {
  const { t, i18n } = useTranslation();
  const { fontScale } = useWindowDimensions();
  // The server's own rules: a swap can be offered until the shift starts, a drop only until its deadline. A time
  // that cannot be read counts as not passed; the server decides then.
  const hasStarted = Date.parse(booking.startsAt) <= now;
  const canDrop = !hasStarted && !(Date.parse(booking.dropUntil) < now);
  const isClosed = booking.dateClosed === true;
  // An offer made before the close stays stored, and shows again if the date reopens.
  const isOffered = !!booking.swapOfferedAt && !hasStarted && !isClosed;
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
      {isOffered ? (
        <Text style={pageStyles.body}>
          {t('translations:shift_swap_offered')}
        </Text>
      ) : (
        <>
          <Tag
            tone={isClosed ? 'quiet' : 'green'}
            text={t(
              isClosed
                ? 'translations:shift_closed'
                : 'translations:shift_booked',
            )}
          />
          {isClosed && booking.dateNote ? (
            <Text style={pageStyles.body}>{booking.dateNote}</Text>
          ) : null}
          {canDrop ? (
            <Text style={pageStyles.body}>
              {t('translations:shift_drop_until', {
                until: dropUntilWords(booking, i18n.language),
              })}
            </Text>
          ) : null}
        </>
      )}
      <View style={fontScale > 1.3 ? styles.column : styles.row}>
        {canDrop ? button('drop', t('translations:shift_drop')) : null}
        {isOffered
          ? button('swap/withdraw', t('translations:shift_swap_withdraw'))
          : booking.slotRemoved || hasStarted || isClosed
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
