import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from '@app/components/Button/Button';
import { Tag } from '@app/components/Tag/Tag';
import { ShiftOccurrence } from '@app/services/shifts/shiftsApi';
import { pageStyles } from '@app/styles/page';
import { color, control, space, typeScale } from '@app/styles/theme';
import { placesLeft, shiftHours } from '@app/utilities/shiftStrip';

type Props = {
  occurrence: ShiftOccurrence;
  busy: boolean;
  // This shift's own button was pressed.
  asked: boolean;
  onBook: () => void;
  onTake: (bookingId: string) => void;
};

// Spec 0092 (AC-4): one shift of the chosen day. Places only, never who booked or who offers a swap (value 5).
export const DayShift = ({
  occurrence,
  busy,
  asked,
  onBook,
  onTake,
}: Props) => {
  const { t } = useTranslation();
  const { openSwap, myBookingId } = occurrence;
  const free = placesLeft(occurrence);
  const hours = shiftHours(occurrence);
  const testID = `occurrence-${occurrence.shiftSlotId}-${occurrence.date}`;

  if (myBookingId || (!openSwap && free <= 0)) {
    return (
      <View style={[styles.shift, styles.closed]} testID={testID}>
        <Text style={styles.hours}>{hours}</Text>
        <Tag
          tone={myBookingId ? 'green' : 'quiet'}
          text={t(
            myBookingId
              ? 'translations:shift_booked'
              : 'translations:shift_full',
          )}
        />
      </View>
    );
  }
  const title = t(
    openSwap ? 'translations:shift_swap_take' : 'translations:shift_book',
  );
  return (
    <View style={styles.shift} testID={testID}>
      <Text style={styles.hours}>{hours}</Text>
      <Text style={pageStyles.body}>
        {openSwap
          ? t('translations:shift_swap_open')
          : t('translations:shift_places_left', { count: free })}
      </Text>
      <Button
        title={title}
        accessibilityLabel={`${title}, ${hours}`}
        onPress={() => (openSwap ? onTake(openSwap.bookingId) : onBook())}
        disabled={busy}
        isLoading={asked}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  shift: {
    gap: space['3'],
    paddingBottom: space['4'],
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  // Nothing to press: one line, or two when the words need them.
  closed: {
    minHeight: control.xl,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  hours: {
    ...typeScale.h3,
    color: color.foreground,
  },
});
