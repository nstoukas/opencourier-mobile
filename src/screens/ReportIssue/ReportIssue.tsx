import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CallDispatch } from '@app/components/CallDispatch/CallDispatch';
import { ChoiceGroup } from '@app/components/ChoiceGroup/ChoiceGroup';
import { FormFailure } from '@app/components/FormFailure/FormFailure';
import { FormPage } from '@app/components/FormPage/FormPage';
import { OrderLine, orderLineOf } from '@app/components/OrderLine/OrderLine';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { SentPage } from '@app/components/SentPage/SentPage';
import { TextField } from '@app/components/TextField/TextField';
import { useSendReport } from '@app/hooks/useSendReport';
import { useWritingNote } from '@app/hooks/useWritingNote';
import { MainScreenProp, MainScreens } from '@app/navigation/main/types';
import { services } from '@app/services/service';
import { pageStyles } from '@app/styles/page';
import { DeliveryIssueReason } from '@app/types/enums';

type Props = MainScreenProp<MainScreens.ReportIssue>;

// The backend stores a note of 500 characters at most (decision 66.11).
const NOTE_MAX_LENGTH = 500;

const REASON_KEYS = {
  [DeliveryIssueReason.WrongAddress]: 'translations:wrong_address',
  [DeliveryIssueReason.NoSignal]: 'translations:no_signal',
  [DeliveryIssueReason.OrderHanded]: 'translations:order_handed',
  [DeliveryIssueReason.FoodNotReady]: 'translations:food_not_ready',
  [DeliveryIssueReason.Other]: 'translations:other',
} as const;

// `keyof typeof` is the type "one of the keys of this object": the reasons a rider can pick here.
type Reason = keyof typeof REASON_KEYS;

const REASONS: Reason[] = [
  DeliveryIssueReason.WrongAddress,
  DeliveryIssueReason.NoSignal,
  DeliveryIssueReason.OrderHanded,
  DeliveryIssueReason.FoodNotReady,
  DeliveryIssueReason.Other,
];

// A tap picks a reason and Send report sends it (row 228), to dispatch, who reads it (decision 66.11).
// In the new design since spec 0091 (AC-7).
export const ReportIssue = ({ navigation, route }: Props) => {
  const { t } = useTranslation();
  const { order } = route.params;
  const [reason, setReason] = useState<Reason | null>(null);
  const [note, setNote] = useState('');
  const report = useSendReport('translations:report_refused_body');
  const { sending, sent, failure, clearFailure } = report;
  const { noteRef, writing, onFocus, onBlur } = useWritingNote();

  // A bare "Other" tells dispatch nothing (decision 66.16).
  const needsNote = reason === DeliveryIssueReason.Other;
  const canSend = reason !== null && (!needsNote || !!note.trim()) && !sending;
  // Spec 0033 (decision 23.16): only once the restaurant has marked the food ready.
  const reasons = REASONS.filter(
    item => item !== DeliveryIssueReason.FoodNotReady || !!order.foodReadyAt,
  );

  const send = () => {
    if (!canSend) {
      return;
    }
    report.send(() =>
      services.orderService.reportIssue({
        id: order.id,
        reason,
        note: needsNote ? note.trim() : undefined,
      }),
    );
  };

  const goBack = () => navigation.goBack();

  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <ScreenHeader title={t('translations:report_issue')} onBack={goBack} />
      {sent ? (
        <SentPage
          words={sent}
          button={{
            title: t('translations:report_sent_back'),
            onPress: goBack,
          }}>
          {/* For help now. */}
          <CallDispatch />
        </SentPage>
      ) : (
        <FormPage
          message={failure ? <FormFailure words={failure} /> : null}
          writingAtEnd={writing}
          button={{
            title: t('translations:report_send'),
            onPress: send,
            disabled: !canSend,
            busy: sending,
          }}>
          <OrderLine text={orderLineOf(order)} />
          <ChoiceGroup
            question={t('translations:report_what_wrong')}
            choices={reasons.map(value => ({
              value,
              title: t(REASON_KEYS[value]),
            }))}
            chosen={reason}
            onChoose={value => {
              setReason(value);
              clearFailure();
            }}
            disabled={sending}
          />
          {needsNote ? (
            <TextField
              ref={noteRef}
              label={t('translations:report_what_happened')}
              hint={t('translations:report_note_hint')}
              value={note}
              onChangeText={text => {
                setNote(text);
                clearFailure();
              }}
              onFocus={onFocus}
              onBlur={onBlur}
              editable={!sending}
              multiline
              autoFocus
              autoCapitalize="sentences"
              maxLength={NOTE_MAX_LENGTH}
              testID="report-note"
            />
          ) : null}
        </FormPage>
      )}
    </ScreenSafeArea>
  );
};
