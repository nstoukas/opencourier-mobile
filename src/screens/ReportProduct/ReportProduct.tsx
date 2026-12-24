import React, { useState } from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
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
import { orderItemsOf } from '@app/utilities/orderItems';

type Props = MainScreenProp<MainScreens.ReportProduct>;
type Kind = 'WRONG_ITEM' | 'MISSING_ITEM';

const NOTE_MAX_LENGTH = 500;
const SOMETHING_ELSE = '__other__';

const KIND_KEYS: Record<Kind, string> = {
  WRONG_ITEM: 'translations:report_product_wrong',
  MISSING_ITEM: 'translations:report_product_missing',
};

// Spec 0032: at the customer's door, what was wrong or missing. The server keeps the note on the
// report and out of the event; the item is free text if it is not on the order.
// Row 234: nothing is chosen when the form opens, so a report never goes with a pick the rider did not make.
export const ReportProduct = ({ navigation, route }: Props) => {
  const { t } = useTranslation();
  const { order } = route.params;
  const [kind, setKind] = useState<Kind | null>(null);
  const [item, setItem] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const report = useSendReport('translations:report_product_refused_body');
  const { sending, sent, failure, clearFailure } = report;
  const { noteRef, writing, onFocus, onBlur } = useWritingNote();

  // `new Set` drops repeats: two lines of the same product are one choice.
  const names = [
    ...new Set(orderItemsOf(order.orderItems).map(({ name }) => name)),
  ];
  const itemTitle = (value: string) =>
    value === SOMETHING_ELSE
      ? t('translations:report_product_something_else')
      : value;
  const needsNote = item === SOMETHING_ELSE;
  const canSend =
    kind !== null && item !== null && (!needsNote || !!note.trim()) && !sending;

  const send = () => {
    if (!canSend) {
      return;
    }
    report.send(() =>
      services.orderService.reportProduct({
        id: order.id,
        kind,
        itemName: needsNote ? undefined : item,
        note: note.trim() || undefined,
      }),
    );
  };

  const goBack = () => navigation.goBack();

  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <ScreenHeader title={t('translations:report_product')} onBack={goBack} />
      {sent ? (
        <SentPage
          words={sent}
          button={{
            title: t('translations:report_sent_back'),
            onPress: goBack,
          }}
        />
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
            choices={(['WRONG_ITEM', 'MISSING_ITEM'] as const).map(value => ({
              value,
              title: t(KIND_KEYS[value]),
            }))}
            chosen={kind}
            onChoose={value => {
              setKind(value);
              clearFailure();
            }}
            disabled={sending}
          />
          {kind ? (
            <ChoiceGroup
              question={t('translations:report_product_which')}
              choices={[...names, SOMETHING_ELSE].map(value => ({
                value,
                title: itemTitle(value),
              }))}
              chosen={item}
              onChoose={value => {
                setItem(value);
                clearFailure();
              }}
              disabled={sending}
            />
          ) : null}
          {kind && item ? (
            <>
              {/* Row 234: the keyboard covers the choices, so they are said again over the note. */}
              {writing ? (
                <Text style={pageStyles.note} testID="chosen-line">
                  {`${t(KIND_KEYS[kind])} · ${itemTitle(item)}`}
                </Text>
              ) : null}
              {/* `key` makes React draw a fresh box when the note becomes needed, so `autoFocus` opens the
                  keyboard. The text is kept in state. */}
              <TextField
                key={needsNote ? 'needed' : 'optional'}
                ref={noteRef}
                label={t(
                  needsNote
                    ? 'translations:report_what_happened'
                    : 'translations:note_optional',
                )}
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
                autoFocus={needsNote}
                autoCapitalize="sentences"
                maxLength={NOTE_MAX_LENGTH}
                testID="report-note"
              />
            </>
          ) : null}
        </FormPage>
      )}
    </ScreenSafeArea>
  );
};
