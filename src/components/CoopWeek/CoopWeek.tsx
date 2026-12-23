import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CoopTotals, CoopWeek as Week } from '@app/types/timeWorked';
import { formatCurrencyFromCents } from '@app/utilities/currency';
import { formatShare, formatWorkDuration } from '@app/utilities/timeWorked';
import { pageStyles } from '@app/styles/page';
import { color, space, typeScale } from '@app/styles/theme';

// Spec 0040 (AC-12): the co-op's week. With too few riders it shows only the sentence, never a figure.
export const CoopWeek = ({
  totals,
  currencyCode,
}: {
  totals: CoopTotals;
  currencyCode: string;
}) => {
  const { t } = useTranslation();
  const words = (week: Week) =>
    week.tooFewRiders
      ? t('translations:time_worked_too_few')
      : t('translations:time_worked_coop_line', {
          hours: formatWorkDuration(week.workSeconds),
          share: formatShare(week.unpaidShare),
          rate:
            week.centsPerHour === null
              ? '—'
              : t('translations:time_worked_per_hour', {
                  amount: formatCurrencyFromCents(
                    week.centsPerHour,
                    currencyCode,
                  ),
                }),
        });
  return (
    <View style={styles.part} testID="coop-week-card">
      <Text style={styles.title} accessibilityRole="header">
        {t('translations:time_worked_coop_title')}
      </Text>
      {(['thisWeek', 'lastWeek'] as const).map(key => (
        <View key={key} accessible>
          <Text style={pageStyles.small}>
            {t(
              key === 'thisWeek'
                ? 'translations:time_worked_this_week'
                : 'translations:time_worked_last_week',
            )}
          </Text>
          <Text style={pageStyles.body}>{words(totals[key])}</Text>
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  part: {
    gap: space['2'],
    padding: space['4'],
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  title: {
    ...typeScale.h4,
    color: color.foreground,
  },
});
