import React, { useState } from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ChoiceGroup } from '@app/components/ChoiceGroup/ChoiceGroup';
import { FormFailure } from '@app/components/FormFailure/FormFailure';
import { FormPage } from '@app/components/FormPage/FormPage';
import { OrderLine } from '@app/components/OrderLine/OrderLine';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { SentPage } from '@app/components/SentPage/SentPage';
import { TextField } from '@app/components/TextField/TextField';
import { useFormOutcome } from '@app/hooks/useFormOutcome';
import { useSendReviewRequest } from '@app/hooks/useReviewRequests';
import { useWritingNote } from '@app/hooks/useWritingNote';
import { MainScreenProp, MainScreens } from '@app/navigation/main/types';
import { pageStyles } from '@app/styles/page';
import { ReviewTopic } from '@app/types/types';

type Props = MainScreenProp<MainScreens.RequestReview>;

// The backend keeps a note of 1000 characters at most (spec 0038, AC-1).
export const REVIEW_NOTE_MAX_LENGTH = 1000;

const TOPICS: { topic: ReviewTopic; label: string }[] = [
  { topic: 'OFFER', label: 'translations:review_topic_offer' },
  { topic: 'PAY', label: 'translations:review_topic_pay' },
  { topic: 'OTHER', label: 'translations:review_topic_other' },
];

// Spec 0038 (AC-1): the rider asks a person to look again at a decision the app took. About one
// delivery (from its pay breakdown) or in general (from the explanation page). A person answers in
// writing by the due date; nothing is decided by the app.
export const RequestReview = ({ navigation, route }: Props) => {
  const { t } = useTranslation();
  const deliveryId = route.params?.deliveryId;
  const deliveryLabel = route.params?.deliveryLabel;
  const payDay = route.params?.payDay;
  const { failure, sent, tellFailure, tellSent, clearFailure } =
    useFormOutcome();
  const send = useSendReviewRequest(tellSent, tellFailure);
  const [topic, setTopic] = useState<ReviewTopic | null>(
    deliveryId ? 'PAY' : null,
  );
  const [note, setNote] = useState('');
  const { noteRef, writing, onFocus, onBlur } = useWritingNote();

  const canSend = !!topic && !!note.trim() && !send.isPending;
  const onSend = () => {
    if (!canSend) {
      return;
    }
    clearFailure();
    send.mutate({
      topic,
      note: note.trim(),
      ...(deliveryId ? { deliveryId } : {}),
    });
  };

  const goBack = () => navigation.goBack();

  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <ScreenHeader title={t('translations:review_title')} onBack={goBack} />
      {sent ? (
        <SentPage
          words={sent}
          button={{
            title: t('translations:session_notice_ok'),
            onPress: goBack,
          }}
        />
      ) : (
        <FormPage
          message={failure ? <FormFailure words={failure} /> : null}
          writingAtEnd={writing}
          button={{
            title: t('translations:review_send'),
            onPress: onSend,
            disabled: !canSend,
            busy: send.isPending,
          }}>
          {deliveryLabel ? <OrderLine text={deliveryLabel} /> : null}
          {/* Row 230: the day this job's pay counts on, as the job page says it. */}
          {payDay ? (
            <Text style={pageStyles.note} testID="review-pay-day">
              {t('translations:earnings_pay_day', { day: payDay })}
            </Text>
          ) : null}
          <ChoiceGroup
            question={t('translations:review_question')}
            choices={TOPICS.map(item => ({
              value: item.topic,
              title: t(item.label),
              testID: `review-topic-${item.topic}`,
            }))}
            chosen={topic}
            onChoose={value => {
              setTopic(value);
              clearFailure();
            }}
            disabled={send.isPending}
          />
          <TextField
            ref={noteRef}
            label={t('translations:review_note_label')}
            hint={t('translations:review_note_hint')}
            value={note}
            onChangeText={text => {
              setNote(text);
              clearFailure();
            }}
            onFocus={onFocus}
            onBlur={onBlur}
            editable={!send.isPending}
            multiline
            autoCapitalize="sentences"
            maxLength={REVIEW_NOTE_MAX_LENGTH}
            testID="review-note"
          />
        </FormPage>
      )}
    </ScreenSafeArea>
  );
};
