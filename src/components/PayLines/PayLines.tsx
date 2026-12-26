import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import moment from 'moment';
import {
  EarningsCompensationLine,
  EarningsDeliveryDetail,
} from '@app/types/earnings';
import { formatCurrencyFromCents } from '@app/utilities/currency';
import { formatKm, REASON_KEYS } from '@app/utilities/earnings';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { coopDate } from '@app/utilities/timeWorked';
import { color, space, typeScale } from '@app/styles/theme';

type Translate = (key: string, options?: Record<string, unknown>) => string;

// "Waiting (7 min)", "Cancelled job, added later on 24 Dec".
const compensationLabel = (
  c: EarningsCompensationLine,
  t: Translate,
): string => {
  let words = REASON_KEYS[c.reason]
    ? t(`translations:${REASON_KEYS[c.reason]}`)
    : c.reason;
  if (c.waitMinutes !== null) {
    words = t('translations:earnings_reason_minutes', {
      reason: words,
      minutes: c.waitMinutes,
    });
  }
  // Spec 0068 (AC-5): a payout settled because the rider delivered this order after all: listed, at 0.
  if (c.settledAmountCents !== undefined && c.settledAmountCents !== null) {
    words = t('translations:earnings_settled', { what: words });
  }
  // Spec 0112 (AC-16): a cancellation's pay stays one line and says so. Not once it counts 0.
  if ((c.weatherCents ?? 0) > 0 && c.amountCents > 0) {
    words = t('translations:earnings_includes_weather', { what: words });
  } else if (c.withoutWeather) {
    // Row 419: why it is less than the offer said.
    words = t('translations:earnings_without_weather', { what: words });
  }
  return c.addedLater
    ? t('translations:earnings_added_later', {
        what: words,
        day: moment(coopDate(Date.parse(c.createdAt)), 'YYYY-MM-DD').format(
          'D MMM',
        ),
      })
    : words;
};

// Spec 0090 (AC-15): what one job paid, line by line in cents from the records; the lines add up to the total.
export const PayLines = ({ detail }: { detail: EarningsDeliveryDetail }) => {
  const { t } = useTranslation();
  const { breakdown } = detail;
  const withKm = (what: string) =>
    t('translations:earnings_fee_km', { what, km: formatKm(detail.paidKm) });

  const fees =
    breakdown.baseFeeCents !== null && breakdown.distanceFeeCents !== null
      ? [
          {
            label: t('translations:earnings_base_fee'),
            cents: breakdown.baseFeeCents,
          },
          {
            label: withKm(t('translations:earnings_distance_fee')),
            cents: breakdown.distanceFeeCents,
          },
          // Spec 0112 (AC-16).
          ...((breakdown.weatherFeeCents ?? 0) > 0
            ? [
                {
                  label: t('translations:earnings_harsh_weather'),
                  cents: breakdown.weatherFeeCents ?? 0,
                },
              ]
            : []),
        ]
      : [
          {
            label: withKm(t('translations:earnings_delivery_pay')),
            cents: breakdown.deliveryPayCents,
          },
        ];
  const lines = [
    ...fees,
    ...(breakdown.tipsCents > 0
      ? [{ label: t('translations:tips'), cents: breakdown.tipsCents }]
      : []),
    ...breakdown.compensations.map(c => ({
      label: compensationLabel(c, t),
      cents: c.amountCents,
    })),
  ];

  const line = (label: string, cents: number, key: string, total = false) => (
    <View key={key} style={styles.line} accessible>
      <Text style={[styles.label, total && styles.total]}>
        {withRoomForAccent(label)}
      </Text>
      <Text style={[styles.amount, total && styles.total]}>
        {formatCurrencyFromCents(cents, detail.currencyCode)}
      </Text>
    </View>
  );

  return (
    <View style={styles.part} testID="earnings-breakdown">
      <Text style={styles.title} accessibilityRole="header">
        {t('translations:earnings_pay_title')}
      </Text>
      {lines.map(({ label, cents }, index) =>
        line(label, cents, `${label}-${index}`),
      )}
      {line(
        t('translations:earnings_total'),
        breakdown.totalCents,
        'total',
        true,
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  part: {
    gap: space['2'],
  },
  title: {
    ...typeScale.h3,
    color: color.foreground,
  },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: space['4'],
  },
  label: {
    ...typeScale.body,
    color: color['muted-foreground'],
    flex: 1,
  },
  amount: {
    ...typeScale.body,
    fontVariant: ['tabular-nums'],
    color: color.foreground,
  },
  total: {
    fontWeight: '700',
    color: color.foreground,
  },
});
