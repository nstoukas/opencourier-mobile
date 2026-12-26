import React, { useCallback, useRef } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CloudSlashIcon } from 'phosphor-react-native/src/icons/CloudSlash';
import moment from 'moment';
import { useTranslation } from 'react-i18next';
import { useFocusEffect } from '@react-navigation/native';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { EmptyPage } from '@app/components/EmptyPage/EmptyPage';
import { FoldedPart } from '@app/components/FoldedPart/FoldedPart';
import { StatusBox } from '@app/components/StatusBox/StatusBox';
import { usePageBottom } from '@app/hooks/usePageBottom';
import { pageStyles } from '@app/styles/page';
import { color, radius, space, typeScale } from '@app/styles/theme';
import { Button, ButtonType } from '@app/components/Button/Button';
import { CaseText } from '@app/components/CaseText/CaseText';
import { MainScreenProp, MainScreens } from '@app/navigation/main/types';
import {
  isNewAnswer,
  useHowItWorks,
  useReviewRequests,
  useSettingChanges,
  useWithdrawReviewRequest,
} from '@app/hooks/useReviewRequests';
import { markReviewsSeen, useReviewSeen } from '@app/services/reviewSeen';
import { clearReviewNotice } from '@app/services/reviewNotice';
// `as` gives the type another name here, because this page's component is called HowItWorks too.
import { HowItWorks as HowItWorksWords, ReviewRequest } from '@app/types/types';
import { caseWords } from '@app/utilities/caseWords';
import { formatCurrencyFromCents } from '@app/utilities/currency';
import { formatShift, formatSpaced } from '@app/utilities/dates';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { weatherPeriodLine } from '@app/utilities/weatherPeriods';

type Props = MainScreenProp<MainScreens.HowItWorks>;

const TOPIC_LABEL = {
  OFFER: 'translations:review_topic_offer',
  PAY: 'translations:review_topic_pay',
  OTHER: 'translations:review_topic_other',
} as const;

const dayAndTime = (iso: string) =>
  `${moment(iso).format(formatSpaced)}, ${moment(iso).format(formatShift)}`;

// Spec 0112 (AC-18): when the harsh weather supplement was on, newest first; nothing when it never was.
const WeatherPeriods = ({
  periods,
}: {
  periods: NonNullable<HowItWorksWords['weatherPeriods']>;
}) => {
  const { t } = useTranslation();
  return periods.length > 0 ? (
    <FoldedPart
      title={t('translations:how_weather_periods')}
      note={t('translations:how_weather_reach')}
      testID="how_weather_periods">
      {periods.map(period => (
        <Text key={period.from} style={pageStyles.body}>
          {weatherPeriodLine(period, t)}
        </Text>
      ))}
    </FoldedPart>
  ) : null;
};

// Spec 0038 (AC-11, AC-8, AC-13): how offers reach the rider and how pay is worked out, in plain
// sentences the server builds from the settings in effect now; what a person decides; what the app
// records; the rider's review requests with their answers; and what changed in the rules.
export const HowItWorks = ({ navigation }: Props) => {
  const { t } = useTranslation();
  const bottom = usePageBottom();
  const howItWorks = useHowItWorks();
  const requests = useReviewRequests();
  const changes = useSettingChanges();
  const { confirmWithdraw, isPending: withdrawing } =
    useWithdrawReviewRequest();
  const seen = useReviewSeen();

  const allRequests = requests.data?.pages.flatMap(page => page.data) ?? [];
  const newAnswers = allRequests
    .filter(request => isNewAnswer(request, seen))
    .map(request => request.id)
    .join(',');
  const allChanges = changes.data?.pages.flatMap(page => page.data) ?? [];

  // An answer stays marked "New" while the rider is on this page, and counts as opened once they
  // leave it. The marks live on this phone only (AC-9).
  const answeredNow = useRef<string[]>([]);
  answeredNow.current = allRequests
    .filter(request => request.status === 'ANSWERED')
    .map(request => request.id);
  useFocusEffect(
    useCallback(() => {
      // The rider is reading the answers now, so the notice about them leaves the shade.
      clearReviewNotice();
      return () => {
        markReviewsSeen(answeredNow.current).catch(() => undefined);
      };
    }, []),
  );

  const refreshing =
    howItWorks.isRefetching || requests.isRefetching || changes.isRefetching;
  const refresh = () => {
    howItWorks.refetch();
    requests.refetch();
    changes.refetch();
  };

  // One part of the server's sentences. Left out while there are none: an older server does not send them all.
  const section = (key: string, lines: string[] | undefined) =>
    lines ? (
      <FoldedPart title={t(`translations:${key}`)} testID={key}>
        {lines.map(line => (
          <Text key={line} style={pageStyles.body}>
            {line}
          </Text>
        ))}
      </FoldedPart>
    ) : null;

  const renderRequest = (request: ReviewRequest) => {
    const isNew = isNewAnswer(request, seen);
    return (
      <View
        key={request.id}
        style={styles.item}
        testID={`review-${request.id}`}>
        <View style={styles.itemHead}>
          <Text style={styles.itemTitle}>
            {t(TOPIC_LABEL[request.topic])}
            {', '}
            {request.delivery
              ? request.delivery.pickupName
              : t('translations:review_general')}
          </Text>
          {isNew ? (
            <Text style={styles.newAnswer}>
              {t('translations:review_new_answer')}
            </Text>
          ) : null}
        </View>
        <Text style={pageStyles.small}>
          {t('translations:review_sent_on', {
            when: dayAndTime(request.createdAt),
          })}
        </Text>
        {/* Spec 0078 (AC-7): an old request's words can be erased; its outcome and dates stay. */}
        <CaseText
          style={pageStyles.body}
          numberOfLines={3}
          words={caseWords(request.note, request.textErasedAt)}
        />
        {request.status === 'OPEN' ? (
          <>
            {request.overdue ? (
              <Text style={styles.overdue}>
                {t('translations:review_overdue')}
              </Text>
            ) : (
              <Text style={pageStyles.small}>
                {withRoomForAccent(
                  t('translations:review_due', {
                    when: dayAndTime(request.dueAt),
                  }),
                )}
              </Text>
            )}
            <Button
              type={ButtonType.white}
              title={t('translations:review_withdraw')}
              disabled={withdrawing}
              onPress={() => confirmWithdraw(request.id)}
            />
          </>
        ) : null}
        {request.status === 'ANSWERED' ? (
          <View style={styles.answer}>
            <Text style={styles.answerTitle}>
              {t(
                request.outcome === 'CHANGED'
                  ? 'translations:review_outcome_changed'
                  : 'translations:review_outcome_stands',
              )}
            </Text>
            <CaseText
              style={pageStyles.body}
              words={caseWords(request.answer, request.textErasedAt)}
            />
            {request.correctionCents != null ? (
              <Text style={styles.answerTitle}>
                {t('translations:review_correction', {
                  amount: formatCurrencyFromCents(
                    request.correctionCents,
                    request.correctionCurrency ?? 'EUR',
                  ),
                })}
              </Text>
            ) : null}
            {request.answeredAt ? (
              <Text style={pageStyles.small}>
                {t('translations:review_answered_on', {
                  when: dayAndTime(request.answeredAt),
                })}
              </Text>
            ) : null}
          </View>
        ) : null}
        {request.status === 'WITHDRAWN' ? (
          <Text style={pageStyles.small}>
            {t('translations:review_withdrawn')}
          </Text>
        ) : null}
      </View>
    );
  };

  const older = (list: { hasNextPage: boolean; fetchNextPage: () => void }) =>
    list.hasNextPage ? (
      <Button
        type={ButtonType.white}
        title={t('translations:show_older')}
        onPress={() => list.fetchNextPage()}
      />
    ) : null;

  const words = howItWorks.data;

  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <ScreenHeader
        title={t('translations:how_title')}
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        contentContainerStyle={{ paddingBottom: bottom }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} />
        }>
        {words ? (
          <>
            {/* Shown with the last numbers loaded when they could not be loaded again (AC-11). */}
            {howItWorks.isError ? (
              <View style={styles.block}>
                <StatusBox
                  tone="yellow"
                  icon={CloudSlashIcon}
                  title={t('translations:how_maybe_stale')}
                  line={t('translations:how_maybe_stale_line')}
                  announce
                  testID="how-stale"
                />
              </View>
            ) : null}
            {section('how_offers', words.offers)}
            {section('how_pay', words.pay)}
            <WeatherPeriods periods={words.weatherPeriods ?? []} />
            {section('how_person_decides', words.personDecides)}
            {section('how_app_records', words.appRecords)}
            {/* Spec 0040 (AC-13): how time worked is counted, and that admins can see it. */}
            {section('how_time_worked', words.timeWorked)}
            {/* Spec 0042 (AC-14): how the Earnings figures are counted. */}
            {section('how_earnings_figures', words.earningsFigures)}
          </>
        ) : howItWorks.isError ? (
          <EmptyPage
            icon={CloudSlashIcon}
            title={t('translations:how_failed')}
            button={{
              title: t('translations:removal_try_again'),
              onPress: refresh,
            }}
            testID="how-failed"
          />
        ) : (
          <ActivityIndicator style={styles.block} />
        )}

        <FoldedPart
          title={t('translations:how_what_changed')}
          // The day of the newest change, so the rider sees at once whether it is news.
          note={
            allChanges[0]
              ? moment(allChanges[0].at).format(formatSpaced)
              : undefined
          }
          // Not loaded: said in the open.
          opensFor={
            changes.isError && allChanges.length === 0 ? 'failed' : undefined
          }
          testID="how_what_changed">
          {allChanges.length === 0 ? (
            changes.isLoading ? (
              <ActivityIndicator />
            ) : (
              <Text style={pageStyles.small}>
                {t(
                  changes.isError
                    ? 'translations:how_changes_failed'
                    : 'translations:how_no_changes',
                )}
              </Text>
            )
          ) : null}
          {allChanges.map((change, index) => (
            <View key={`${change.at}-${index}`} style={styles.item}>
              <Text style={styles.itemTitle}>{change.label}</Text>
              <Text style={pageStyles.body}>
                {t('translations:how_change_line', {
                  from: change.oldText,
                  to: change.newText,
                })}
              </Text>
              <Text style={pageStyles.small}>
                {t('translations:how_change_by', {
                  when: dayAndTime(change.at),
                })}
              </Text>
            </View>
          ))}
          {older(changes)}
        </FoldedPart>

        {allRequests.length > 0 || requests.isError ? (
          <FoldedPart
            title={t('translations:how_your_reviews')}
            opensFor={
              newAnswers || (allRequests.length === 0 ? 'failed' : undefined)
            }
            news={newAnswers ? t('translations:review_new_answer') : undefined}
            testID="how_your_reviews">
            {allRequests.length === 0 ? (
              <Text style={pageStyles.small}>
                {t('translations:review_list_failed')}
              </Text>
            ) : null}
            {allRequests.map(renderRequest)}
            {older(requests)}
          </FoldedPart>
        ) : null}

        <View style={styles.block}>
          <Text style={pageStyles.note}>
            {words
              ? t('translations:how_ask_review_body', {
                  days: words.reviewAnswerDays,
                })
              : t('translations:how_ask_review_body_plain')}
          </Text>
          <Button
            type={ButtonType.white}
            title={t('translations:review_ask')}
            onPress={() => navigation.navigate(MainScreens.RequestReview, {})}
          />
        </View>
      </ScrollView>
    </ScreenSafeArea>
  );
};

const styles = StyleSheet.create({
  block: {
    gap: space['3'],
    padding: space['4'],
  },
  item: {
    gap: space['1'],
    paddingBottom: space['3'],
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  itemHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space['2'],
  },
  itemTitle: {
    ...typeScale.h4,
    color: color.foreground,
    flexShrink: 1,
  },
  overdue: {
    ...typeScale['body-sm'],
    color: color.destructive,
  },
  newAnswer: {
    ...typeScale.caption,
    color: color['success-foreground'],
    backgroundColor: color.success,
    borderRadius: radius.full,
    overflow: 'hidden',
    paddingHorizontal: space['2'],
    paddingVertical: 2,
  },
  answer: {
    gap: space['1'],
    marginTop: space['1'],
    padding: space['3'],
    backgroundColor: color.muted,
    borderRadius: radius.lg,
  },
  answerTitle: {
    ...typeScale.h4,
    color: color.foreground,
  },
});
