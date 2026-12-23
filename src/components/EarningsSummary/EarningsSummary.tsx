import React from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import moment from 'moment';
import { EarningsFigures } from '@app/types/earnings';
import { formatCurrencyFromCents } from '@app/utilities/currency';
import { waitMinutes } from '@app/utilities/earnings';
import { formatWorkDuration } from '@app/utilities/timeWorked';
import { pageStyles } from '@app/styles/page';
import { color, space, typeScale } from '@app/styles/theme';

type Translate = (key: string, options?: Record<string, unknown>) => string;

/** "8 drop offs · 3 h 12 min worked"; money without a drop off is said as such (spec 0090, AC-3). */
export const periodNote = (figures: EarningsFigures, t: Translate): string => {
  const time = formatWorkDuration(figures.workSeconds);
  if (figures.dropOffCount > 0 || figures.moneyCents === 0) {
    return t('translations:earnings_period_note', {
      count: figures.dropOffCount,
      time,
    });
  }
  const paid = t('translations:earnings_paid_without_deliveries');
  return figures.workSeconds > 0 ? `${paid} · ${time}` : paid;
};

type Props = {
  figures: EarningsFigures;
  currencyCode: string;
  soFar: boolean;
  // A week cut at the rider's first reachable day counts from there (spec 0042, AC-5).
  cutFrom: string | null;
};

// Spec 0090 (AC-3, AC-4): a day's or a week's money and its figures, all worked out by the server.
export const EarningsSummary = ({
  figures,
  currencyCode,
  soFar,
  cutFrom,
}: Props) => {
  const { t } = useTranslation();
  const largeLetters = useWindowDimensions().fontScale > 1.3;
  const money = (cents: number) => formatCurrencyFromCents(cents, currencyCode);
  const perHour = (cents: number | null) =>
    cents === null
      ? '—'
      : t('translations:time_worked_per_hour', { amount: money(cents) });

  // "—" when there is nothing to divide by.
  const cells = [
    {
      id: 'figure-per-hour',
      value: perHour(figures.centsPerHour),
      label: t('translations:earnings_per_hour_worked'),
    },
    {
      id: 'figure-per-hour-on-job',
      value: perHour(figures.activeCentsPerHour),
      label: t('translations:earnings_per_hour_on_job'),
    },
    {
      id: 'figure-per-km',
      value:
        figures.centsPerPaidKm === null
          ? '—'
          : t('translations:earnings_per_km', {
              amount: money(figures.centsPerPaidKm),
            }),
      label: t('translations:earnings_per_paid_km'),
    },
    {
      id: 'figure-pickup-wait',
      value:
        figures.medianPickupWaitSeconds === null
          ? '—'
          : t('translations:earnings_minutes', {
              minutes: waitMinutes(figures.medianPickupWaitSeconds),
            }),
      label: t('translations:earnings_pickup_wait', {
        count: figures.pickupWaitCount,
      }),
    },
  ];

  const note = [
    periodNote(figures, t),
    soFar ? t('translations:earnings_so_far') : null,
    cutFrom
      ? t('translations:earnings_counted_from', {
          day: moment(cutFrom, 'YYYY-MM-DD').format('D MMM'),
        })
      : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={styles.summary} testID="earnings-figures">
      <View>
        <Text style={styles.total}>{money(figures.moneyCents)}</Text>
        <Text style={pageStyles.note}>{note}</Text>
      </View>
      <View style={styles.grid}>
        {cells.map(cell => (
          <View
            key={cell.id}
            style={[styles.cell, largeLetters && styles.cellWide]}
            accessible
            testID={cell.id}>
            <Text style={styles.value}>{cell.value}</Text>
            <Text style={pageStyles.small}>{cell.label}</Text>
          </View>
        ))}
      </View>
      <View style={styles.quiet}>
        <Text style={pageStyles.small}>
          {t('translations:time_worked_split', {
            job: formatWorkDuration(figures.jobSeconds),
            wait: formatWorkDuration(figures.paidWaitSeconds),
            unpaid: formatWorkDuration(figures.unpaidSeconds),
          })}
        </Text>
        {figures.noJobMoneyCents > 0 ? (
          <Text style={pageStyles.small}>
            {t('translations:earnings_money_no_job', {
              amount: money(figures.noJobMoneyCents),
            })}
          </Text>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  summary: {
    gap: space['4'],
    paddingHorizontal: space['4'],
  },
  total: {
    ...typeScale.amount,
    color: color.foreground,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: space['4'],
    paddingVertical: space['4'],
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: color.border,
  },
  cell: {
    width: '50%',
    paddingRight: space['3'],
  },
  cellWide: {
    width: '100%',
  },
  value: {
    ...typeScale.h3,
    fontVariant: ['tabular-nums'],
    color: color.foreground,
  },
  quiet: {
    gap: space['1'],
  },
});
