import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, ButtonType } from '@app/components/Button/Button';
import { CaseText } from '@app/components/CaseText/CaseText';
import { clearReviewNotice } from '@app/services/reviewNotice';
import { markReviewsSeen } from '@app/services/reviewSeen';
import { ReviewRequest } from '@app/types/types';
import { caseWords } from '@app/utilities/caseWords';
import { formatCurrencyFromCents } from '@app/utilities/currency';
import { coopDayAndClock } from '@app/utilities/dateLabels';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { pageStyles } from '@app/styles/page';
import { color, radius, space, typeScale } from '@app/styles/theme';

const TOPIC_KEYS = {
  OFFER: 'review_topic_offer',
  PAY: 'review_topic_pay',
  OTHER: 'review_topic_other',
} as const;

type Props = {
  review: ReviewRequest;
  withdrawing: boolean;
  onWithdraw: () => void;
};

// Spec 0090 (AC-18): the rider's review request about this job: open, with Withdraw, or a person's answer.
export const ReviewBox = ({ review, withdrawing, onWithdraw }: Props) => {
  const { t } = useTranslation();
  const answered = review.status === 'ANSWERED';
  const changed = review.outcome === 'CHANGED';

  // Shown here the answer counts as read once the rider leaves, as on How offers and pay work. On this phone only.
  useEffect(() => {
    if (!answered) {
      return;
    }
    clearReviewNotice();
    return () => {
      markReviewsSeen([review.id]).catch(() => undefined);
    };
  }, [answered, review.id]);

  return (
    <View style={styles.box} testID="earnings-review">
      <Text style={[styles.tag, answered && changed && styles.tagGood]}>
        {withRoomForAccent(
          t(
            !answered
              ? 'translations:review_open_title'
              : changed
              ? 'translations:review_outcome_changed'
              : 'translations:review_outcome_stands',
          ),
        )}
      </Text>
      {answered ? (
        <>
          <CaseText
            style={pageStyles.body}
            words={caseWords(review.answer, review.textErasedAt)}
          />
          {review.correctionCents != null ? (
            <Text style={styles.strong}>
              {t('translations:review_correction', {
                amount: formatCurrencyFromCents(
                  review.correctionCents,
                  review.correctionCurrency ?? undefined,
                ),
              })}
            </Text>
          ) : null}
          {review.answeredAt ? (
            <Text style={pageStyles.small}>
              {t('translations:review_answered_on', {
                when: coopDayAndClock(Date.parse(review.answeredAt)),
              })}
            </Text>
          ) : null}
        </>
      ) : (
        <>
          <Text style={styles.strong}>
            {t(`translations:${TOPIC_KEYS[review.topic]}`)}
          </Text>
          <CaseText
            style={pageStyles.body}
            words={caseWords(review.note, review.textErasedAt)}
          />
          <Text style={[pageStyles.small, review.overdue && styles.overdue]}>
            {withRoomForAccent(
              review.overdue
                ? t('translations:review_overdue')
                : t('translations:review_due', {
                    when: coopDayAndClock(Date.parse(review.dueAt)),
                  }),
            )}
          </Text>
          <Button
            type={ButtonType.white}
            title={t('translations:review_withdraw')}
            disabled={withdrawing}
            onPress={onWithdraw}
          />
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  box: {
    gap: space['2'],
    padding: space['4'],
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.lg,
  },
  tag: {
    ...typeScale['body-sm'],
    color: color.foreground,
    backgroundColor: color.secondary,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: color.secondary,
    borderRadius: radius.full,
    overflow: 'hidden',
    paddingHorizontal: space['3'],
    paddingVertical: space['0.5'],
  },
  tagGood: {
    backgroundColor: color['success-soft'],
    borderColor: color.success,
  },
  strong: {
    ...typeScale.h4,
    color: color.foreground,
  },
  overdue: {
    color: color.destructive,
  },
});
