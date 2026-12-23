import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CaretDownIcon } from 'phosphor-react-native/src/icons/CaretDown';
import { CaretUpIcon } from 'phosphor-react-native/src/icons/CaretUp';
import { Icon } from '@app/components/Icon/Icon';
import { EarningsShift } from '@app/types/earnings';
import { formatCurrencyFromCents } from '@app/utilities/currency';
import { dayLabel } from '@app/utilities/dateLabels';
import {
  coopDate,
  coopWhen,
  formatWorkDuration,
} from '@app/utilities/timeWorked';
import { pageStyles } from '@app/styles/page';
import { color, control, space, typeScale } from '@app/styles/theme';

// A break shorter than a minute would read "Break 01:35 to 01:35", so it gets its own words. It is
// never hidden: the rider still sees that the pause was recorded (row 120, decision 75.43).
const isUnderAMinute = (b: { startedAt: string; endedAt: string }) =>
  Date.parse(b.endedAt) - Date.parse(b.startedAt) < 60_000;

// What a shift's title opens: its time, its money, its breaks and what changed the rider's status.
const ShiftDetails = ({
  shift,
  startDay,
}: {
  shift: EarningsShift;
  startDay: string;
}) => {
  const { t } = useTranslation();
  const money = (cents: number) =>
    formatCurrencyFromCents(cents, shift.currencyCode);
  // The clock time, with the day in front when it is not the day the shift began (row 231).
  const when = (iso: string) => coopWhen(Date.parse(iso), startDay);
  return (
    <View style={styles.details} testID="time-worked-shift-details">
      <Text style={pageStyles.body}>
        {[
          formatWorkDuration(shift.workSeconds),
          money(shift.moneyCents),
          shift.centsPerHour === null
            ? null
            : t('translations:time_worked_per_hour', {
                amount: money(shift.centsPerHour),
              }),
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      <Text style={pageStyles.small}>
        {t('translations:time_worked_split', {
          job: formatWorkDuration(shift.jobSeconds),
          wait: formatWorkDuration(shift.paidWaitSeconds),
          unpaid: formatWorkDuration(shift.unpaidSeconds),
        })}
      </Text>
      {shift.lateMoneyCents > 0 ? (
        <Text style={pageStyles.small}>
          {t('translations:time_worked_added_later', {
            amount: money(shift.lateMoneyCents),
          })}
        </Text>
      ) : null}
      {shift.breaks.map(b => (
        <Text key={b.startedAt} style={pageStyles.small}>
          {isUnderAMinute(b)
            ? t('translations:time_worked_break_under_a_minute', {
                start: when(b.startedAt),
              })
            : t('translations:time_worked_break', {
                start: when(b.startedAt),
                end: when(b.endedAt),
              })}
        </Text>
      ))}
      <Text style={styles.detailsTitle}>
        {t('translations:time_worked_details_status')}
      </Text>
      {shift.statusChanges.map(change => (
        <Text key={`${change.at}-${change.toStatus}`} style={pageStyles.small}>
          {t('translations:time_worked_status_line', {
            time: when(change.at),
            from: t(`translations:time_worked_status_${change.fromStatus}`),
            to: t(`translations:time_worked_status_${change.toStatus}`),
            cause: t(
              `translations:time_worked_cause_${change.cause}${
                change.cause === 'CUT_OFF' && change.byAdmin ? '_ADMIN' : ''
              }`,
            ),
          })}
        </Text>
      ))}
    </View>
  );
};

type Props = {
  shift: EarningsShift;
  // The day on show (YYYY-MM-DD): a shift can have begun before it.
  date: string;
  // The jobs' rows.
  children: React.ReactNode;
};

// Spec 0090 (AC-5): one shift: its title, which opens its details, and its jobs. Times are the co-op's.
export const ShiftJobs = ({ shift, date, children }: Props) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const startDay = coopDate(Date.parse(shift.startedAt));
  const endDay = coopDate(
    shift.endedAt ? Date.parse(shift.endedAt) : Date.now(),
  );
  // Row 231: a shift over midnight says both days; one within a day keeps its plain clock times.
  const start = coopWhen(
    Date.parse(shift.startedAt),
    endDay === startDay ? startDay : null,
  );
  return (
    <View>
      <Pressable
        style={styles.head}
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        testID="time-worked-shift">
        <View style={styles.words}>
          <Text style={styles.title}>
            {shift.endedAt
              ? t('translations:earnings_shift', {
                  start,
                  end: coopWhen(Date.parse(shift.endedAt), startDay),
                })
              : t('translations:earnings_shift_open', { start })}
          </Text>
          {startDay < date ? (
            <Text style={pageStyles.small}>
              {t('translations:earnings_continues_from', {
                day: dayLabel(startDay),
              })}
            </Text>
          ) : null}
          {shift.startedBeforeRange ? (
            <Text style={pageStyles.small}>
              {t('translations:time_worked_started_before')}
            </Text>
          ) : null}
        </View>
        <Icon
          icon={open ? CaretUpIcon : CaretDownIcon}
          size={20}
          tone="muted-foreground"
        />
      </Pressable>
      {open ? <ShiftDetails shift={shift} startDay={startDay} /> : null}
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  head: {
    minHeight: control.xl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    paddingHorizontal: space['4'],
    paddingVertical: space['2'],
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  words: {
    flex: 1,
  },
  title: {
    ...typeScale['body-sm'],
    fontWeight: typeScale.h4.fontWeight,
    color: color['muted-foreground'],
  },
  details: {
    gap: space['1'],
    padding: space['4'],
    backgroundColor: color.muted,
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  detailsTitle: {
    ...typeScale['body-sm'],
    fontWeight: typeScale.h4.fontWeight,
    color: color.foreground,
    marginTop: space['2'],
  },
});
