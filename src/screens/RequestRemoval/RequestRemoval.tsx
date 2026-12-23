import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { WarningCircleIcon } from 'phosphor-react-native/src/icons/WarningCircle';
import { CallDispatch } from '@app/components/CallDispatch/CallDispatch';
import { ChoiceGroup } from '@app/components/ChoiceGroup/ChoiceGroup';
import { EmptyPage } from '@app/components/EmptyPage/EmptyPage';
import { FormFailure } from '@app/components/FormFailure/FormFailure';
import { FormPage } from '@app/components/FormPage/FormPage';
import { LoadingBlocks } from '@app/components/LoadingBlocks/LoadingBlocks';
import { OrderLine, orderLineOf } from '@app/components/OrderLine/OrderLine';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { TextField } from '@app/components/TextField/TextField';
import { useFormOutcome } from '@app/hooks/useFormOutcome';
import {
  useRemovalBusy,
  useRemovalReasons,
  useSendRemovalRequest,
} from '@app/hooks/useRemovalRequest';
import { useWritingNote } from '@app/hooks/useWritingNote';
import { currentLanguage } from '@app/localization/appLanguage';
import { MainScreenProp, MainScreens } from '@app/navigation/main/types';
import { pageStyles } from '@app/styles/page';
import { RemovalReason } from '@app/types/types';
import { removalReasonLabel } from '@app/utilities/removalRequest';

type Props = MainScreenProp<MainScreens.RequestRemoval>;

// The backend stores a note of 500 characters at most (spec 0035, AC-3).
const NOTE_MAX_LENGTH = 500;

// Spec 0035 (AC-3): the rider picks a reason, seeing first whether it pays, adds a note and sends.
// The request changes nothing about the job until dispatch answers.
export const RequestRemoval = ({ navigation, route }: Props) => {
  const { t } = useTranslation();
  const { order } = route.params;
  const reasons = useRemovalReasons();
  const { failure, tellFailure, clearFailure } = useFormOutcome();
  const { send } = useSendRemovalRequest(tellFailure);
  const sending = useRemovalBusy(order.id);
  const [selected, setSelected] = useState<RemovalReason | null>(null);
  const [note, setNote] = useState('');
  const { noteRef, writing, onFocus, onBlur } = useWritingNote();

  const canSend =
    !!selected && (!selected.needsNote || !!note.trim()) && !sending;
  const titleOf = (reason: RemovalReason) =>
    removalReasonLabel(reason, currentLanguage());
  const paidOf = (reason: RemovalReason) =>
    t(
      reason.paid
        ? 'translations:removal_paid'
        : 'translations:removal_not_paid',
    );

  const onSend = () => {
    if (!selected) {
      return;
    }
    clearFailure();
    send(
      {
        orderId: order.id,
        reasonId: selected.id,
        note: note.trim() || undefined,
      },
      () => navigation.goBack(),
    );
  };

  const body = () => {
    if (reasons.data) {
      return (
        <FormPage
          message={failure ? <FormFailure words={failure} /> : null}
          writingAtEnd={writing}
          button={{
            title: t('translations:removal_send'),
            onPress: onSend,
            disabled: !canSend,
            busy: sending,
          }}>
          <OrderLine text={orderLineOf(order)} />
          <ChoiceGroup
            question={t('translations:removal_intro')}
            choices={reasons.data.map(reason => ({
              value: reason.id,
              title: titleOf(reason),
              line: paidOf(reason),
              testID: `removal-reason-${reason.id}`,
            }))}
            chosen={selected?.id ?? null}
            onChoose={id => {
              setSelected(
                reasons.data.find(reason => reason.id === id) ?? null,
              );
              clearFailure();
            }}
            disabled={sending}
          />
          {selected ? (
            <>
              {/* Row 234: the keyboard covers the reasons, so the chosen one and its pay stay in sight. */}
              {writing ? (
                <Text style={pageStyles.note} testID="chosen-line">
                  {`${titleOf(selected)} · ${paidOf(selected)}`}
                </Text>
              ) : null}
              {/* `key` makes React draw a fresh box for each reason, so `autoFocus` opens the keyboard when
                  a note is needed. The text is kept in state. */}
              <TextField
                key={selected.id}
                ref={noteRef}
                label={t(
                  selected.needsNote
                    ? 'translations:report_what_happened'
                    : 'translations:note_optional',
                )}
                hint={
                  selected.needsNote
                    ? t('translations:removal_note_needed')
                    : undefined
                }
                value={note}
                onChangeText={text => {
                  setNote(text);
                  clearFailure();
                }}
                onFocus={onFocus}
                onBlur={onBlur}
                editable={!sending}
                multiline
                autoFocus={selected.needsNote}
                autoCapitalize="sentences"
                maxLength={NOTE_MAX_LENGTH}
                testID="removal-note"
              />
            </>
          ) : null}
        </FormPage>
      );
    }
    if (reasons.isError) {
      return (
        <ScrollView contentContainerStyle={styles.failed}>
          <EmptyPage
            icon={WarningCircleIcon}
            title={t('translations:removal_reasons_failed')}
            line={t('translations:removal_reasons_failed_line')}
            button={{
              title: t('translations:removal_try_again'),
              onPress: () => reasons.refetch(),
            }}
            testID="removal-reasons-failed">
            <CallDispatch />
          </EmptyPage>
        </ScrollView>
      );
    }
    return <LoadingBlocks />;
  };

  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <ScreenHeader
        title={t('translations:removal_title')}
        onBack={() => navigation.goBack()}
      />
      {body()}
    </ScreenSafeArea>
  );
};

const styles = StyleSheet.create({
  // In the middle, and in reach when large letters make it taller than the screen.
  failed: {
    flexGrow: 1,
  },
});
