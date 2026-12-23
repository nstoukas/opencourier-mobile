import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import moment from 'moment';
import { CalendarBlankIcon } from 'phosphor-react-native/src/icons/CalendarBlank';
import { CaretLeftIcon } from 'phosphor-react-native/src/icons/CaretLeft';
import { CaretRightIcon } from 'phosphor-react-native/src/icons/CaretRight';
import { Icon } from '@app/components/Icon/Icon';
import { MonthCalendar } from '@app/components/MonthCalendar/MonthCalendar';
import { useEarningsMonth } from '@app/hooks/useEarnings';
import { dayLabel } from '@app/utilities/dateLabels';
import { EarningsMode, monthOf, periodDates } from '@app/utilities/earnings';
import { addDays } from '@app/utilities/timeWorked';
import {
  borderWidth,
  color,
  control,
  radius,
  space,
  typeScale,
} from '@app/styles/theme';

type Props = {
  mode: EarningsMode;
  onMode: (mode: EarningsMode) => void;
  // The day shown, or a day of the week shown (YYYY-MM-DD).
  date: string;
  onDate: (date: string) => void;
  // The first day the rider can open; null while not known.
  reachFrom: string | null;
  today: string;
};

const MODES: EarningsMode[] = ['day', 'week'];

// Spec 0090 (AC-1, AC-2): Day or Week, the period with its arrows, and the calendar under it.
export const PeriodPicker = ({
  mode,
  onMode,
  date,
  onDate,
  reachFrom,
  today,
}: Props) => {
  const { t } = useTranslation();
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(monthOf(today));
  // Another period on show: the calendar has done its work.
  useEffect(() => setCalendarOpen(false), [mode, date]);
  const calendar = useEarningsMonth(calendarMonth, calendarOpen);
  const marked = useMemo(
    () =>
      new Set(
        (calendar.data?.days ?? [])
          .filter(day => day.workSeconds > 0 || day.moneyCents > 0)
          .map(day => day.date),
      ),
    [calendar.data],
  );

  const dates = periodDates(mode, date);
  const first = dates[0] ?? date;
  const last = dates[dates.length - 1] ?? date;
  const step = dates.length;
  // Back stops at the first day the rider can open, forward at today (spec 0042, AC-9).
  const canGoBack = !reachFrom || addDays(first, -1) >= reachFrom;
  const canGoForward = addDays(first, step) <= today;
  const move = (days: number) => {
    const next = addDays(date, days);
    onDate(
      next > today ? today : reachFrom && next < reachFrom ? reachFrom : next,
    );
  };

  const short = (day: string) => moment(day, 'YYYY-MM-DD').format('D MMM');
  const period =
    mode === 'week'
      ? t('translations:earnings_week_label', {
          from: short(first),
          to: short(last),
        })
      : date === today
      ? t('translations:earnings_today', { day: dayLabel(date) })
      : dayLabel(date);

  const arrow = (
    direction: 'previous' | 'next',
    enabled: boolean,
    days: number,
  ) => (
    <Pressable
      style={[styles.arrow, !enabled && styles.off]}
      disabled={!enabled}
      onPress={() => move(days)}
      accessibilityRole="button"
      accessibilityLabel={t(`translations:earnings_${direction}_period`)}
      accessibilityState={{ disabled: !enabled }}
      testID={`earnings-${direction}`}>
      <Icon
        icon={direction === 'previous' ? CaretLeftIcon : CaretRightIcon}
        size={20}
      />
    </Pressable>
  );

  return (
    <View style={styles.picker}>
      <View style={styles.modes} accessibilityRole="tablist">
        {MODES.map(item => (
          <Pressable
            key={item}
            style={[styles.mode, mode === item && styles.modeOn]}
            onPress={() => onMode(item)}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === item }}
            testID={`earnings-mode-${item}`}>
            <Text style={[styles.modeText, mode === item && styles.modeTextOn]}>
              {t(`translations:earnings_mode_${item}`)}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.period}>
        {arrow('previous', canGoBack, -step)}
        <Pressable
          style={styles.label}
          onPress={() => {
            setCalendarMonth(monthOf(date));
            setCalendarOpen(!calendarOpen);
          }}
          accessibilityRole="button"
          accessibilityState={{ expanded: calendarOpen }}
          accessibilityHint={t('translations:earnings_open_calendar')}
          testID="earnings-period">
          <Icon icon={CalendarBlankIcon} size={20} />
          <Text style={styles.labelText}>{period}</Text>
        </Pressable>
        {arrow('next', canGoForward, step)}
      </View>
      {calendarOpen ? (
        <MonthCalendar
          month={calendarMonth}
          selected={dates}
          marked={marked}
          minDate={reachFrom}
          maxDate={today}
          onPick={picked => {
            onDate(picked);
            // Also when it is the day already shown.
            setCalendarOpen(false);
          }}
          onMonthChange={setCalendarMonth}
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  picker: {
    gap: space['4'],
    padding: space['4'],
  },
  modes: {
    flexDirection: 'row',
    padding: space['1'],
    borderRadius: radius.lg,
    backgroundColor: color.muted,
  },
  mode: {
    flex: 1,
    minHeight: control.xl,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.muted,
  },
  modeOn: {
    backgroundColor: color.background,
    borderColor: color.input,
  },
  modeText: {
    ...typeScale.h4,
    color: color['muted-foreground'],
    paddingHorizontal: 1,
  },
  modeTextOn: {
    color: color.foreground,
  },
  period: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['2'],
  },
  arrow: {
    width: control.xl,
    height: control.xl,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.lg,
    borderWidth: borderWidth.control,
    borderColor: color.input,
  },
  off: {
    opacity: 0.5,
  },
  label: {
    flex: 1,
    minHeight: control.xl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space['2'],
  },
  labelText: {
    ...typeScale.h4,
    color: color.foreground,
    flexShrink: 1,
    textAlign: 'center',
  },
});
