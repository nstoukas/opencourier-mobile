import React, { useEffect, useRef, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import moment from 'moment';
import { ArrowsClockwiseIcon } from 'phosphor-react-native/src/icons/ArrowsClockwise';
import { CalendarBlankIcon } from 'phosphor-react-native/src/icons/CalendarBlank';
import { CloudSlashIcon } from 'phosphor-react-native/src/icons/CloudSlash';
import { FilePdfIcon } from 'phosphor-react-native/src/icons/FilePdf';
import { ScalesIcon } from 'phosphor-react-native/src/icons/Scales';
import { WarningCircleIcon } from 'phosphor-react-native/src/icons/WarningCircle';
import {
  ScreenSafeArea,
  TAB_EDGES,
} from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { CoopWeek } from '@app/components/CoopWeek/CoopWeek';
import { EarningsRow } from '@app/components/EarningsRow/EarningsRow';
import {
  EarningsSummary,
  periodNote,
} from '@app/components/EarningsSummary/EarningsSummary';
import { EmptyPage } from '@app/components/EmptyPage/EmptyPage';
import { LoadingBlocks } from '@app/components/LoadingBlocks/LoadingBlocks';
import { PeriodPicker } from '@app/components/PeriodPicker/PeriodPicker';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { SettingRow } from '@app/components/SettingRow/SettingRow';
import { ShiftJobs } from '@app/components/ShiftJobs/ShiftJobs';
import { StatusBox } from '@app/components/StatusBox/StatusBox';
import { TabScreenProp, TabScreens } from '@app/navigation/tabs/types';
import { MainScreens } from '@app/navigation/main/types';
import { detailFailureOf, useEarningsMonths } from '@app/hooks/useEarnings';
import { useCoopTotals } from '@app/hooks/useTimeWorked';
import { serverCode } from '@app/hooks/useMoveDropoffPin';
import { useHasNewReviewAnswer } from '@app/hooks/useReviewRequests';
import { renderServerText } from '@app/localization/serverText';
import { queryClient } from '@app/services/queryClient';
import {
  EarningsFigures,
  EarningsJob,
  EarningsMonth,
} from '@app/types/earnings';
import { formatCurrencyFromCents } from '@app/utilities/currency';
import { dayLabel } from '@app/utilities/dateLabels';
import {
  asOfLabel,
  EarningsMode,
  endLabelKey,
  formatKm,
  jobDate,
  jobMinutes,
  jobMoneyCents,
  mergeMonths,
  monthOf,
  monthsOfPeriod,
  noShiftJobOn,
  periodDates,
  shiftsOnDay,
  weekStartOf,
} from '@app/utilities/earnings';
import { QueryKeys } from '@app/utilities/queryKeys';
import { coopClock, coopDate } from '@app/utilities/timeWorked';
import { pageStyles } from '@app/styles/page';
import { color, space, typeScale } from '@app/styles/theme';

type Props = TabScreenProp<TabScreens.Earnings>;

// The newest reach any saved month carries: a month saved yesterday can hold yesterday's reach, which on the
// 1st of a month would let the screen ask for a month the server now refuses.
const savedReach = (): string | undefined =>
  queryClient
    .getQueriesData<EarningsMonth>({ queryKey: [QueryKeys.earningsMonth] })
    .map(([, data]) => data?.reachFrom)
    .filter((reach): reach is string => !!reach)
    .sort()
    .pop();

const nothingIn = (figures: EarningsFigures) =>
  figures.workSeconds === 0 &&
  figures.moneyCents === 0 &&
  figures.dropOffCount === 0;

// Specs 0042 and 0090: what the rider earned in a day or a week, and the jobs or days under it. Every figure
// and rate comes from the server; the phone picks which days, shifts and jobs to show, and adds up only a
// row's own minutes and money from that job's own numbers.
export const Earnings = ({ navigation }: Props) => {
  const { t } = useTranslation();
  const today = coopDate(Date.now());
  const [mode, setMode] = useState<EarningsMode>('day');
  const [picked, setPicked] = useState(today);

  // A week can reach into next month (not started yet), or back into a month wholly before the
  // rider's reach: the server refuses both, so they are never asked for.
  const knownReach = savedReach();
  // The reach moves on by a day each day: a day left on screen can fall out of it.
  const date = knownReach && picked < knownReach ? knownReach : picked;
  const months = monthsOfPeriod(mode, date).filter(
    month =>
      month <= monthOf(today) && (!knownReach || month >= monthOf(knownReach)),
  );
  const queries = useEarningsMonths(months, useIsFocused());
  const loaded = queries
    .map(query => query.data)
    .filter((data): data is EarningsMonth => data !== undefined);
  const merged = mergeMonths(loaded);
  const reachFrom = merged.reachFrom ?? knownReach ?? null;
  const coop = useCoopTotals();
  // Spec 0038: an answered review request this phone has not shown yet.
  const hasNewAnswer = useHasNewReviewAnswer();

  // The tabs stay mounted, so the screen keeps the day it was showing. After midnight, a screen
  // that was showing "today" moves to the new today on coming back into view; a day the rider picked on
  // purpose stays. A ref (a value kept between renders that does not cause one) holds the last today.
  const lastToday = useRef(today);
  const page = useRef<ScrollView>(null);

  // The tabs stay mounted, so the month, the co-op's week and the review answers are read again
  // each time Earnings comes into view (AC-13). An Offline rider gets no push for a review answer.
  useEffect(
    () =>
      navigation.addListener('focus', () => {
        const now = coopDate(Date.now());
        if (now !== lastToday.current) {
          const old = lastToday.current;
          setPicked(current => (current === old ? now : current));
          lastToday.current = now;
        }
        [
          QueryKeys.earningsMonth,
          QueryKeys.coopTotals,
          QueryKeys.reviewRequests,
        ].forEach(key =>
          queryClient.invalidateQueries(
            { queryKey: [key] },
            // Coming into view already starts the month's read: join it, not ask twice.
            { cancelRefetch: false },
          ),
        );
      }),
    [navigation],
  );

  // Only the rider's own pull shows the spinner; background refetches (focus, retries) do not.
  const [pulling, setPulling] = useState(false);
  const refresh = () => {
    setPulling(true);
    Promise.allSettled([
      ...queries.map(query => query.refetch()),
      coop.refetch(),
    ]).finally(() => setPulling(false));
  };

  const dates = periodDates(mode, date);
  const first = dates[0] ?? date;
  const shownWeek =
    mode === 'week'
      ? merged.weeks.find(week => week.weekStart === weekStartOf(date))
      : undefined;
  const figures =
    mode === 'week' ? shownWeek : merged.days.find(day => day.date === date);
  const money = (cents: number) =>
    formatCurrencyFromCents(cents, merged.currencyCode);

  const jobRow = (job: EarningsJob) => (
    <EarningsRow
      key={`${job.deliveryId}-${job.acceptedAt}`}
      title={t('translations:earnings_job_places', {
        from: job.pickupName,
        to: job.dropoffArea ?? '—',
      })}
      line={[
        coopClock(Date.parse(job.acceptedAt)),
        job.paidKm === null ? '—' : formatKm(job.paidKm),
        t('translations:earnings_minutes', {
          minutes: jobMinutes(job, Date.now()),
        }),
        // A delivered job says nothing here: the list is about the others (spec 0042, AC-8).
        endLabelKey(job) === 'earnings_end_delivered'
          ? null
          : t(`translations:${endLabelKey(job)}`),
      ]
        .filter(Boolean)
        .join(' · ')}
      amount={money(jobMoneyCents(job))}
      onPress={() =>
        navigation.navigate(MainScreens.EarningsDelivery, {
          deliveryId: job.deliveryId,
        })
      }
      testID="earnings-job"
    />
  );

  // Day: the jobs under each shift that touched the day, then those in no recorded shift (AC-5).
  const dayList = (): React.ReactNode[] => {
    const loose = merged.jobsInNoShift
      .filter(job => jobDate(job) === date)
      .sort((a, b) => (a.acceptedAt < b.acceptedAt ? 1 : -1));
    const shifts = shiftsOnDay(merged.shifts, date, Date.now()).map(shift => (
      <ShiftJobs key={shift.startedAt} shift={shift}>
        {shift.jobs.map(jobRow)}
      </ShiftJobs>
    ));
    return loose.length === 0
      ? shifts
      : [
          ...shifts,
          <View key="loose">
            <Text style={styles.listTitle} accessibilityRole="header">
              {t('translations:earnings_not_in_shift')}
            </Text>
            {loose.map(jobRow)}
          </View>,
        ];
  };

  // Week: its days that had anything, newest first (AC-7). A tap shows the day.
  const weekList = (): React.ReactNode[] =>
    dates
      .filter(day => day <= today && (!reachFrom || day >= reachFrom))
      .map(day => ({ day, of: merged.days.find(d => d.date === day) }))
      .filter(
        ({ day, of }) =>
          (of && !nothingIn(of)) ||
          shiftsOnDay(merged.shifts, day, Date.now()).length > 0 ||
          noShiftJobOn(merged.jobsInNoShift, day),
      )
      .reverse()
      .map(({ day, of }) => (
        <EarningsRow
          key={day}
          title={dayLabel(day)}
          line={of ? periodNote(of, t) : '—'}
          amount={of ? money(of.moneyCents) : '—'}
          onPress={() => {
            setPicked(day);
            setMode('day');
            // The week was scrolled down to this row: the day opens at its date and total (row 378).
            page.current?.scrollTo({ y: 0, animated: false });
          }}
          testID={`earnings-day-${day}`}
        />
      ));

  const tryAgain = {
    title: t('translations:removal_try_again'),
    onPress: refresh,
  };

  const couldNotLoad = () => {
    const error = queries.find(query => query.isError)?.error;
    if (error && detailFailureOf(error) === 'noConnection') {
      return (
        <EmptyPage
          icon={CloudSlashIcon}
          title={t('translations:earnings_no_connection')}
          line={t('translations:earnings_needs_connection')}
          button={tryAgain}
          testID="earnings-needs-connection"
        />
      );
    }
    return (
      <EmptyPage
        icon={WarningCircleIcon}
        // Spec 0078 (AC-9): days so old that the co-op no longer keeps their hours say so, in the server's words.
        title={
          serverCode(error) === 'TIME_WORKED_NOT_KEPT'
            ? renderServerText('server.error.TIME_WORKED_NOT_KEPT')
            : t('translations:earnings_could_not_load_days')
        }
        button={tryAgain}
        testID="earnings-could-not-load"
      />
    );
  };

  // A month whose last try failed, while its saved copy is shown. React Query counts failures from the
  // first try (`failureCount`), so the note shows at once instead of after every retry; `failureReason`
  // is the error of that try. "No connection" only when the server never answered (spec 0042, AC-13).
  const olderFigures = () => {
    const failed = queries.filter(
      query => query.data && (query.isError || query.failureCount > 0),
    );
    if (failed.length === 0) {
      return null;
    }
    const offline = failed.some(
      query =>
        detailFailureOf(query.error ?? query.failureReason) === 'noConnection',
    );
    // The oldest of the saved months shown says how old the screen is.
    const asOf = Math.min(
      ...queries.filter(query => query.data).map(query => query.dataUpdatedAt),
    );
    return (
      <StatusBox
        tone="yellow"
        icon={offline ? CloudSlashIcon : ArrowsClockwiseIcon}
        title={t(
          offline
            ? 'translations:earnings_no_connection'
            : 'translations:earnings_refresh_failed',
        )}
        line={t('translations:earnings_as_of', { time: asOfLabel(asOf) })}
        announce
        testID="earnings-as-of"
      />
    );
  };

  const recordedFromDay = merged.recordedFrom
    ? coopDate(Date.parse(merged.recordedFrom))
    : null;
  // Why older days are empty, or cannot be opened.
  const notes: string[] = [];
  if (recordedFromDay && first < recordedFromDay) {
    notes.push(
      t('translations:time_worked_recorded_from', {
        date: moment(recordedFromDay, 'YYYY-MM-DD').format('D MMM YYYY'),
      }),
    );
  }
  if (loaded.length > 0 && reachFrom && first <= reachFrom) {
    notes.push(t('translations:earnings_older_ask_coop'));
  }

  const body = () => {
    if (loaded.length === 0) {
      return queries.some(query => query.isLoading) ? (
        <LoadingBlocks />
      ) : (
        couldNotLoad()
      );
    }
    const list = mode === 'day' ? dayList() : weekList();
    const older = olderFigures();
    // A month of this week that is not here: its days are missing from the list, not from the total.
    const daysMissing =
      mode === 'week' &&
      // Any failure so far, also while it is being tried again, so the box does not come and go.
      queries.some(
        query =>
          !query.data && (query.failureCount > 0 || query.errorUpdateCount > 0),
      );
    const boxes =
      older || daysMissing ? (
        <View style={styles.boxes}>
          {older}
          {daysMissing ? (
            <StatusBox
              tone="yellow"
              icon={WarningCircleIcon}
              title={t('translations:earnings_some_days_missing')}
              line={t('translations:earnings_some_days_missing_line')}
              announce
              testID="earnings-days-missing"
            />
          ) : null}
        </View>
      ) : null;

    if (!figures && list.length === 0) {
      // The copy on the phone does not reach this period (yesterday's, after midnight): not "No work".
      return (
        <>
          {boxes}
          {queries.some(query => query.isFetching) ? (
            <LoadingBlocks />
          ) : (
            couldNotLoad()
          )}
        </>
      );
    }
    const empty = !figures || nothingIn(figures);
    if (empty && list.length === 0) {
      return (
        <>
          {boxes}
          <EmptyPage
            icon={CalendarBlankIcon}
            title={t(
              mode === 'day'
                ? 'translations:earnings_no_work_day'
                : 'translations:earnings_no_work_week',
            )}
            testID="earnings-no-work"
          />
        </>
      );
    }
    return (
      <>
        {boxes}
        {figures && !empty ? (
          <EarningsSummary
            figures={figures}
            currencyCode={merged.currencyCode}
            soFar={shownWeek?.soFar === true}
            cutFrom={shownWeek?.cutAtReach ? reachFrom : null}
          />
        ) : null}
        <View style={styles.list}>
          {mode === 'week' && list.length > 0 ? (
            <Text style={styles.listTitle} accessibilityRole="header">
              {t('translations:earnings_days')}
            </Text>
          ) : null}
          {list}
        </View>
      </>
    );
  };

  return (
    <ScreenSafeArea edges={TAB_EDGES} style={pageStyles.screen}>
      <ScreenHeader title={t('translations:earnings')} />
      <ScrollView
        ref={page}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={pulling} onRefresh={refresh} />
        }>
        <PeriodPicker
          mode={mode}
          onMode={setMode}
          date={date}
          onDate={setPicked}
          reachFrom={reachFrom}
          today={today}
        />
        {hasNewAnswer ? (
          <View style={styles.boxes}>
            <StatusBox
              tone="blue"
              icon={ScalesIcon}
              title={t('translations:review_notice_title')}
              onPress={() => navigation.navigate(MainScreens.HowItWorks)}
              testID="earnings-new-answer"
            />
          </View>
        ) : null}
        {body()}
        {/* The co-op's figures are always this week's, so an older week does not show them. */}
        {mode === 'week' &&
        weekStartOf(date) === weekStartOf(today) &&
        loaded.length > 0 &&
        coop.data ? (
          <CoopWeek totals={coop.data} currencyCode={merged.currencyCode} />
        ) : null}
        {notes.length > 0 ? (
          <View style={styles.quiet}>
            {notes.map(note => (
              <Text key={note} style={pageStyles.small}>
                {note}
              </Text>
            ))}
          </View>
        ) : null}
        <SettingRow
          icon={FilePdfIcon}
          title={t('translations:statements_title')}
          onPress={() => navigation.navigate(MainScreens.Statements)}
          testID="earnings-statements"
        />
        <SettingRow
          icon={ScalesIcon}
          title={t('translations:how_title')}
          onPress={() => navigation.navigate(MainScreens.HowItWorks)}
          testID="how-it-works-link"
        />
      </ScrollView>
    </ScreenSafeArea>
  );
};

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingBottom: space['4'],
  },
  boxes: {
    gap: space['3'],
    paddingHorizontal: space['4'],
    paddingBottom: space['4'],
  },
  list: {
    paddingTop: space['4'],
  },
  listTitle: {
    ...typeScale['body-sm'],
    fontWeight: typeScale.h4.fontWeight,
    color: color['muted-foreground'],
    paddingHorizontal: space['4'],
    paddingVertical: space['2'],
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  quiet: {
    gap: space['1'],
    padding: space['4'],
  },
});
