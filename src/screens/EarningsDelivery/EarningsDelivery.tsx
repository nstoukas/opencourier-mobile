import React, { useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import moment from 'moment';
import { ArrowsClockwiseIcon } from 'phosphor-react-native/src/icons/ArrowsClockwise';
import { CloudSlashIcon } from 'phosphor-react-native/src/icons/CloudSlash';
import { EraserIcon } from 'phosphor-react-native/src/icons/Eraser';
import { QuestionIcon } from 'phosphor-react-native/src/icons/Question';
import { ScalesIcon } from 'phosphor-react-native/src/icons/Scales';
import { WarningIcon } from 'phosphor-react-native/src/icons/Warning';
import { WarningCircleIcon } from 'phosphor-react-native/src/icons/WarningCircle';
import { EmptyPage } from '@app/components/EmptyPage/EmptyPage';
import { Icon } from '@app/components/Icon/Icon';
import { JobTimeline } from '@app/components/JobTimeline/JobTimeline';
import { LoadingBlocks } from '@app/components/LoadingBlocks/LoadingBlocks';
import { PayLines } from '@app/components/PayLines/PayLines';
import { ReviewBox } from '@app/components/ReviewBox/ReviewBox';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { SettingRow } from '@app/components/SettingRow/SettingRow';
import { StatusBox } from '@app/components/StatusBox/StatusBox';
import { WhyYouSection } from '@app/components/WhyYouSection/WhyYouSection';
import { MainScreenProp, MainScreens } from '@app/navigation/main/types';
import { detailFailureOf, useEarningsDelivery } from '@app/hooks/useEarnings';
import {
  useReviewOf,
  useWithdrawReviewRequest,
} from '@app/hooks/useReviewRequests';
import { useAnswerRead } from '@app/hooks/useAnswerRead';
import { usePageBottom } from '@app/hooks/usePageBottom';
import { EarningsDeliveryDetail } from '@app/types/earnings';
import { formatCurrencyFromCents } from '@app/utilities/currency';
import { dayLabel } from '@app/utilities/dateLabels';
import {
  asOfLabel,
  endLabelKey,
  payDayOf,
  waitMinutes,
} from '@app/utilities/earnings';
import { orderCodeOf } from '@app/utilities/jobCard';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { coopClock, coopDate } from '@app/utilities/timeWorked';
import { pageStyles } from '@app/styles/page';
import { color, radius, space, typeScale } from '@app/styles/theme';

type Props = MainScreenProp<MainScreens.EarningsDelivery>;

type HeldJob = EarningsDeliveryDetail['jobs'][number];

const dayOf = (iso: string) => coopDate(Date.parse(iso));
const clock = (iso: string) => coopClock(Date.parse(iso));

// "Tuesday 22 Dec, 20:14 to 20:26", with the end's day when it is another one; no end while it is held.
const heldFromTo = (
  job: HeldJob,
  t: (key: string, options?: Record<string, unknown>) => string,
): string => {
  const start = `${dayLabel(dayOf(job.acceptedAt))}, ${clock(job.acceptedAt)}`;
  if (!job.endedAt) {
    return start;
  }
  const end =
    dayOf(job.endedAt) === dayOf(job.acceptedAt)
      ? clock(job.endedAt)
      : `${moment(dayOf(job.endedAt), 'YYYY-MM-DD').format('D MMM')}, ${clock(
          job.endedAt,
        )}`;
  return t('translations:time_worked_shift', { start, end });
};

// Row 230: the accept day this pay counts on in Earnings. None while the rider still holds the job or when
// nothing was earned: the line would name a day for pay that does not exist yet, or at all.
const payDayFor = (detail: EarningsDeliveryDetail): string | null =>
  detail.breakdown.totalCents > 0 &&
  !detail.jobs.some(job => job.endLabel === 'IN_PROGRESS')
    ? payDayOf(detail.jobs)
    : null;

// Which day the pay counts on is only a question when there is more than one day to choose from.
const payDayInDoubt = (jobs: HeldJob[]): boolean =>
  jobs.length > 1 ||
  jobs.some(
    job => !!job.endedAt && dayOf(job.endedAt) !== dayOf(job.acceptedAt),
  );

// The money, where from and to, and each time the rider held the order (AC-13, AC-14).
const JobTop = ({
  detail,
  payDay,
}: {
  detail: EarningsDeliveryDetail;
  payDay: string | null;
}) => {
  const { t } = useTranslation();
  return (
    <View style={styles.top}>
      <Text style={styles.total}>
        {formatCurrencyFromCents(
          detail.breakdown.totalCents,
          detail.currencyCode,
        )}
      </Text>
      <Text style={pageStyles.body}>
        {withRoomForAccent(
          t('translations:earnings_job_places', {
            from: detail.pickupName,
            to: detail.dropoffArea ?? '—',
          }),
        )}
      </Text>
      {detail.jobs.map(job => (
        <View key={job.acceptedAt} testID="earnings-held">
          <Text style={pageStyles.note}>{heldFromTo(job, t)}</Text>
          <Text style={pageStyles.small}>
            {[
              // Still held: its minutes would stand still while the page is open.
              ...(job.endLabel === 'IN_PROGRESS'
                ? []
                : [
                    t('translations:earnings_minutes', {
                      minutes: job.minutes,
                    }),
                    job.pickupWaitSeconds === null
                      ? null
                      : t('translations:earnings_job_wait', {
                          minutes: waitMinutes(job.pickupWaitSeconds),
                        }),
                  ]),
              t(`translations:${endLabelKey(job)}`),
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
      ))}
      {payDay && payDayInDoubt(detail.jobs) ? (
        <Text style={pageStyles.small} testID="earnings-pay-day">
          {withRoomForAccent(
            t('translations:earnings_pay_day', { day: payDay }),
          )}
        </Text>
      ) : null}
      {/* Spec 0078 (AC-5): once the customer's details are erased, the area is all that is kept of them. */}
      {detail.customerErasedAt ? (
        <View
          style={styles.erased}
          accessible
          testID="earnings-customer-erased">
          <Icon icon={EraserIcon} size={16} tone="muted-foreground" />
          <Text style={[pageStyles.small, styles.erasedWords]}>
            {t('translations:earnings_customer_erased')}
          </Text>
        </View>
      ) : null}
    </View>
  );
};

// Specs 0042 (AC-10, AC-11) and 0090: one delivery as this rider held it: what it paid, why it came to them,
// what happened, and how to ask a person to look again.
export const EarningsDelivery = ({ navigation, route }: Props) => {
  const { t } = useTranslation();
  const bottom = usePageBottom();
  const { deliveryId } = route.params;
  const job = useEarningsDelivery(deliveryId);
  // Row 229: the rider's own review request about this delivery, if any, and its Withdraw.
  const review = useReviewOf(deliveryId);
  const onScroll = useAnswerRead(review.data);
  const { confirmWithdraw, isPending: withdrawing } =
    useWithdrawReviewRequest();
  // Only the rider's own pull shows the spinner; background refetches and retries do not.
  const [pulling, setPulling] = useState(false);
  const refresh = () => {
    setPulling(true);
    // The pull reads the review request again too, but the spinner follows the job itself.
    review.refetch();
    job.refetch().finally(() => setPulling(false));
  };
  // Row 230: the order code the job card showed, never the long id.
  const orderCode = `#${orderCodeOf(deliveryId)}`;
  const detail = job.data;

  // With nothing to show, say why: no signal and never opened on this phone, not this rider's job (a 404), or
  // any other answer from the server.
  const couldNotLoad = () => {
    const failure = detailFailureOf(job.error);
    if (failure === 'notFound') {
      return (
        <EmptyPage
          icon={QuestionIcon}
          title={t('translations:delivery_not_found')}
          line={t('translations:earnings_detail_not_found')}
          testID="earnings-job-not-found"
        />
      );
    }
    const offline = failure === 'noConnection';
    return (
      <EmptyPage
        icon={offline ? CloudSlashIcon : WarningCircleIcon}
        title={t(
          offline
            ? 'translations:earnings_no_connection'
            : 'translations:earnings_detail_could_not_load',
        )}
        line={
          offline
            ? t('translations:earnings_detail_needs_connection')
            : undefined
        }
        button={{
          title: t('translations:removal_try_again'),
          onPress: refresh,
        }}
        testID="earnings-job-failed"
      />
    );
  };

  const page = (shown: EarningsDeliveryDetail) => {
    const payDay = payDayFor(shown);
    // For the review request and the complaint: "R101 Kitchen · #tz8n38".
    const deliveryLabel = `${shown.pickupName} · ${orderCode}`;
    const offline =
      detailFailureOf(job.error ?? job.failureReason) === 'noConnection';
    return (
      <>
        <View style={styles.content}>
          {/* The note shows from the first failed try, not after every retry (`failureCount`); "No connection"
              only when the server never answered (spec 0042, AC-13). */}
          {job.isError || job.failureCount > 0 ? (
            <StatusBox
              tone="yellow"
              icon={offline ? CloudSlashIcon : ArrowsClockwiseIcon}
              title={t(
                offline
                  ? 'translations:earnings_no_connection'
                  : 'translations:earnings_refresh_failed',
              )}
              line={t('translations:earnings_as_of', {
                time: asOfLabel(job.dataUpdatedAt),
              })}
              announce
              testID="earnings-as-of"
            />
          ) : null}
          {review.data ? (
            <ReviewBox
              review={review.data}
              withdrawing={withdrawing}
              onWithdraw={() => review.data && confirmWithdraw(review.data.id)}
            />
          ) : null}
          <JobTop detail={shown} payDay={payDay} />
          <PayLines detail={shown} />
          <WhyYouSection
            whyYou={shown.whyYou ?? null}
            money={cents => formatCurrencyFromCents(cents, shown.currencyCode)}
            onHowItWorks={() => navigation.navigate(MainScreens.HowItWorks)}
          />
          <JobTimeline
            timeline={shown.timeline}
            startedAt={shown.jobs[0]?.acceptedAt}
          />
        </View>
        {/* Row 229: never a second request while one is open. Until the requests have been read once the row
            waits; if they cannot be read it works, and the server still refuses a second. */}
        {review.data?.status === 'OPEN' ? null : (
          <SettingRow
            icon={ScalesIcon}
            title={t('translations:review_ask')}
            line={t(
              review.isLoading
                ? 'translations:review_open_loading'
                : 'translations:review_from_delivery_hint',
            )}
            disabled={review.isLoading}
            onPress={() =>
              navigation.navigate(MainScreens.RequestReview, {
                deliveryId,
                deliveryLabel,
                payDay: payDay ?? undefined,
              })
            }
            testID="earnings-review-ask"
          />
        )}
        {/* Spec 0052 (AC-2): only the co-op reads it. */}
        <SettingRow
          icon={WarningIcon}
          title={t('translations:complaint_file')}
          line={t('translations:complaint_from_delivery_hint')}
          onPress={() =>
            navigation.navigate(MainScreens.FileComplaint, {
              deliveryId,
              deliveryLabel,
            })
          }
          testID="earnings-complaint"
        />
      </>
    );
  };

  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <ScreenHeader
        title={t('translations:earnings_order', { code: orderCode })}
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        onScroll={onScroll}
        scrollEventThrottle={100}
        contentContainerStyle={[styles.page, { paddingBottom: bottom }]}
        refreshControl={
          <RefreshControl refreshing={pulling} onRefresh={refresh} />
        }>
        {detail ? (
          page(detail)
        ) : job.isLoading ? (
          <LoadingBlocks />
        ) : (
          couldNotLoad()
        )}
      </ScrollView>
    </ScreenSafeArea>
  );
};

const styles = StyleSheet.create({
  page: {
    flexGrow: 1,
  },
  content: {
    gap: space['6'],
    padding: space['4'],
  },
  top: {
    gap: space['1'],
  },
  total: {
    ...typeScale.amount,
    color: color.foreground,
  },
  erased: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['2'],
    marginTop: space['2'],
    paddingHorizontal: space['3'],
    paddingVertical: space['1'],
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: color.input,
    borderRadius: radius.md,
  },
  erasedWords: {
    flex: 1,
  },
});
