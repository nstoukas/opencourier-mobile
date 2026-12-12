import React, { useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, ButtonType } from '@app/components/Button/Button';
import { BackNavButton } from '@app/components/BackNavButton/BackNavButton';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { MainScreenProp, MainScreens } from '@app/navigation/main/types';
import { services } from '@app/services/service';
import { orderItemsOf } from '@app/utilities/orderItems';
import { useWritingNote } from '@app/hooks/useWritingNote';
import { styles } from './ReportProduct.styles';

type Props = MainScreenProp<MainScreens.ReportProduct>;
type Kind = 'WRONG_ITEM' | 'MISSING_ITEM';

const NOTE_MAX_LENGTH = 500;
const SOMETHING_ELSE = '__other__';

// Spec 0032: at the customer's door, what was wrong or missing. The server keeps the note on the
// report and out of the event; the item is free text if it is not on the order.
export const ReportProduct = ({ navigation, route }: Props) => {
  const { t } = useTranslation();
  const { bottom } = useSafeAreaInsets();
  const { order } = route.params;
  const names = orderItemsOf(order.orderItems).map(item => item.name);
  // Row 234: nothing is chosen when the form opens, so a report never goes with a pick the rider
  // did not make. Null: not chosen yet; Send waits for both.
  const [kind, setKind] = useState<Kind | null>(null);
  const [item, setItem] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  // True while the rider writes the note: the keyboard is up and may cover the chips, so the
  // choice is repeated above the note (row 234). It ends on blur or when the keyboard hides.
  const { noteRef, writing, onFocus, onBlur } = useWritingNote();
  // useRef keeps one value across redraws without redrawing; here, a handle on the ScrollView.
  const scrollRef = useRef<ScrollView>(null);

  const canSend =
    kind !== null &&
    item !== null &&
    (item !== SOMETHING_ELSE || note.trim() !== '');

  const kindLabel = (value: Kind) =>
    t(
      value === 'WRONG_ITEM'
        ? 'translations:report_product_wrong'
        : 'translations:report_product_missing',
    );
  const itemLabel = (value: string) =>
    value === SOMETHING_ELSE
      ? t('translations:report_product_something_else')
      : value;
  // "Wrong item · Margherita": what is picked so far, said in one line.
  const chosenLine = [
    kind !== null ? kindLabel(kind) : null,
    item !== null ? itemLabel(item) : null,
  ]
    .filter(part => part !== null)
    .join(' · ');

  const send = async () => {
    if (sending || !canSend || kind === null || item === null) {
      return;
    }
    setSending(true);
    try {
      await services.orderService.reportProduct({
        id: order.id,
        kind,
        itemName: item === SOMETHING_ELSE ? undefined : item,
        note: note.trim() || undefined,
      });
      // Says it went and who sees it, so the rider knows before the job screen comes back. Row 237: the
      // same words as a sent Report issue (row 228); the thanks had no body and an English OK.
      Alert.alert(
        t('translations:report_issue_sent_title'),
        t('translations:report_issue_sent_body'),
        [
          {
            text: t('translations:report_sent_back'),
            onPress: () => navigation.goBack(),
          },
        ],
      );
    } catch (error) {
      // The message only: the whole error would print the rider's token in the log.
      console.log('Could not send the report', (error as Error)?.message);
      const refused = axios.isAxiosError(error) && !!error.response;
      Alert.alert(
        t('translations:report_failed_title'),
        t(
          refused
            ? 'translations:report_product_refused_body'
            : 'translations:report_failed_body',
        ),
      );
    } finally {
      setSending(false);
    }
  };

  // Each row of chips is one choice out of several, so they are radios, as in ReportIssue (row 228).
  const chip = (label: string, selected: boolean, onPress: () => void) => (
    <TouchableOpacity
      key={label}
      style={[styles.chip, selected && styles.chipSelected]}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}>
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
        {label}
      </Text>
    </TouchableOpacity>
  );

  return (
    <ScreenSafeArea style={styles.safe}>
      <View style={styles.navHeader}>
        <Text
          style={styles.title}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}>
          {t('translations:report_product')}
        </Text>
        <BackNavButton onPress={() => navigation.goBack()} />
      </View>
      {/* Lifts the note above the keyboard on both systems, as in ReportIssue. Android no longer
          makes room by itself since the app draws edge to edge (SDK 35), so it needs the padding
          too (row 114); the ScrollView inside can then scroll the note into view. */}
      <KeyboardAvoidingView style={styles.keyboardArea} behavior="padding">
        <ScrollView
          ref={scrollRef}
          // With the note's keyboard up, a tap on a chip picks it at once instead of only
          // closing the keyboard (React Native's default), as in ReportIssue (row 228).
          keyboardShouldPersistTaps="handled"
          // The keyboard shrinks this view (the padding above); while the note is written, scroll
          // to the end so the chosen line, the note and Send all show above the keyboard.
          onLayout={() => {
            if (writing) {
              scrollRef.current?.scrollToEnd({ animated: true });
            }
          }}
          contentContainerStyle={[
            styles.content,
            // Android: ScreenSafeArea pads only iOS, so Send stays clear of the gesture bar.
            { paddingBottom: Platform.OS === 'android' ? bottom + 16 : 16 },
          ]}>
          <View style={styles.row} accessibilityRole="radiogroup">
            {chip(
              t('translations:report_product_wrong'),
              kind === 'WRONG_ITEM',
              () => setKind('WRONG_ITEM'),
            )}
            {chip(
              t('translations:report_product_missing'),
              kind === 'MISSING_ITEM',
              () => setKind('MISSING_ITEM'),
            )}
          </View>
          <View style={styles.row} accessibilityRole="radiogroup">
            {names.map(name => chip(name, item === name, () => setItem(name)))}
            {chip(
              t('translations:report_product_something_else'),
              item === SOMETHING_ELSE,
              () => setItem(SOMETHING_ELSE),
            )}
          </View>
          {writing && chosenLine !== '' && (
            <Text style={styles.chosenLine} numberOfLines={1}>
              {chosenLine}
            </Text>
          )}
          <TextInput
            ref={noteRef}
            style={styles.noteInput}
            value={note}
            onChangeText={setNote}
            onFocus={onFocus}
            onBlur={onBlur}
            placeholder={t('translations:report_note_placeholder')}
            multiline
            maxLength={NOTE_MAX_LENGTH}
          />
          <Button
            type={ButtonType.redBGRedText}
            title={t('translations:report_send')}
            disabled={sending || !canSend}
            isLoading={sending}
            onPress={send}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenSafeArea>
  );
};
