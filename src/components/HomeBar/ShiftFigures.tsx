import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useCurrentTimeWorked } from '@app/hooks/useTimeWorked';
import { formatCurrencyFromCents } from '@app/utilities/currency';
import { formatWorkDuration } from '@app/utilities/timeWorked';
import { color, space, typeScale } from '@app/styles/theme';

// Spec 0084 (AC-3), spec 0040 (AC-10): the open shift's money over the time worked, or only the
// break's text on a break. Nothing with no open shift, never zeros. Euros per hour are in Earnings.
export const ShiftFigures = ({ inFront }: { inFront: boolean }) => {
  const { t } = useTranslation();
  const { view } = useCurrentTimeWorked(inFront);

  if (view.kind === 'none') {
    return null;
  }
  if (view.kind === 'break') {
    return (
      <Text style={styles.time} testID="shift-figures">
        {t('translations:time_worked_on_break', { minutes: view.breakMinutes })}
      </Text>
    );
  }
  return (
    <View style={styles.box} accessible testID="shift-figures">
      <Text style={styles.money}>
        {formatCurrencyFromCents(view.moneyCents, view.currencyCode)}
      </Text>
      <Text style={styles.time}>{formatWorkDuration(view.workSeconds)}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  // `marginLeft: 'auto'` keeps the figures at the right edge, on their own row too.
  box: {
    marginLeft: 'auto',
    alignItems: 'flex-end',
    paddingVertical: space['0.5'],
  },
  money: {
    ...typeScale.h4,
    lineHeight: 22,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    color: color.foreground,
  },
  time: {
    ...typeScale.caption,
    marginLeft: 'auto',
    fontVariant: ['tabular-nums'],
    color: color['muted-foreground'],
  },
});
