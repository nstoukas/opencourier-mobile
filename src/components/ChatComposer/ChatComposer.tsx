import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { PackageIcon } from 'phosphor-react-native/src/icons/Package';
import { PaperPlaneTiltIcon } from 'phosphor-react-native/src/icons/PaperPlaneTilt';
import { XIcon } from 'phosphor-react-native/src/icons/X';
import { Icon } from '@app/components/Icon/Icon';
import { CHAT_MESSAGE_MAX_LENGTH } from '@app/hooks/useChat';
import { useKeyboardShown } from '@app/hooks/useKeyboardShown';
import { usePageBottom } from '@app/hooks/usePageBottom';
import {
  borderWidth,
  color,
  control,
  radius,
  space,
  typeScale,
} from '@app/styles/theme';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { spokenField } from '@app/utilities/spokenField';

type Props = {
  // The co-op's ready answers.
  answers: string[];
  // The code of the order the next messages go with, if any.
  order: string | null;
  onDropOrder: () => void;
  // False when there was nothing to send, so the words stay.
  onSend: (text: string) => boolean;
};

// `Pick<Props, ...>`: only these two of the composer's own props.
const ReadyAnswers = ({
  answers,
  oneRow,
  onSend,
}: Pick<Props, 'answers' | 'onSend'> & { oneRow: boolean }) => (
  <ScrollView
    // The phone cannot turn a sideways list into the other kind, so each is its own.
    key={oneRow ? 'one-row' : 'rows'}
    horizontal={oneRow}
    showsHorizontalScrollIndicator={false}
    persistentScrollbar
    keyboardShouldPersistTaps="handled"
    style={[styles.answers, !oneRow && styles.answersRows]}
    contentContainerStyle={[styles.answersIn, !oneRow && styles.wrap]}
    testID="chat-answers">
    {answers.map((answer, index) => (
      // AC-13 of spec 0034: one tap sends it. The index keeps two equal answers in the co-op's list apart.
      <Pressable
        key={`${index}-${answer}`}
        style={[styles.answer, !oneRow && styles.answerWrapped]}
        onPress={() => onSend(answer)}
        accessibilityRole="button"
        testID={`chat-preset-${answer}`}>
        <Text style={styles.answerWords}>{withRoomForAccent(answer)}</Text>
      </Pressable>
    ))}
  </ScrollView>
);

// Spec 0092 (AC-10 to AC-12): the ready answers, the order it is about, and the field, under the conversation.
export const ChatComposer = ({
  answers,
  order,
  onDropOrder,
  onSend,
}: Props) => {
  const { t } = useTranslation();
  const { fontScale } = useWindowDimensions();
  const keyboardShown = useKeyboardShown();
  const bottom = usePageBottom();
  const [text, setText] = useState('');
  const canSend = text.trim().length > 0;
  const large = fontScale > 1.3;
  // Several rows would leave no room for the conversation.
  const oneRow = keyboardShown || large;
  // Large letters and the keyboard: a rider who writes needs the room more than the answers.
  const showAnswers = answers.length > 0 && !(keyboardShown && large);

  return (
    <View
      style={[
        styles.composer,
        { paddingBottom: (keyboardShown ? 0 : bottom) + space['3'] },
      ]}>
      {showAnswers ? (
        <ReadyAnswers answers={answers} oneRow={oneRow} onSend={onSend} />
      ) : null}
      {order ? (
        <View style={styles.order} testID="chat-order">
          <Icon icon={PackageIcon} size={20} />
          <Text
            style={styles.orderWords}
            accessibilityLabel={t('translations:chat_about_order', { order })}>
            {large ? order : t('translations:chat_about_order', { order })}
          </Text>
          <Pressable
            style={styles.square}
            onPress={onDropOrder}
            accessibilityRole="button"
            accessibilityLabel={t('translations:chat_not_about_order')}
            testID="chat-drop-order">
            <Icon icon={XIcon} size={20} />
          </Pressable>
        </View>
      ) : null}
      <View style={styles.writing}>
        <TextInput
          style={[
            styles.input,
            {
              maxHeight:
                typeScale.body.lineHeight * fontScale * (large ? 2 : 4) +
                space['2'] * 2,
            },
          ]}
          value={text}
          onChangeText={setText}
          placeholder={t('translations:chat_placeholder')}
          placeholderTextColor={color['muted-foreground']}
          accessibilityLabel={spokenField(
            t('translations:chat_placeholder'),
            text,
          )}
          multiline
          maxLength={CHAT_MESSAGE_MAX_LENGTH}
          testID="chat-input"
        />
        <Pressable
          style={[styles.square, styles.send, !canSend && styles.off]}
          disabled={!canSend}
          onPress={() => {
            if (onSend(text)) {
              setText('');
            }
          }}
          accessibilityRole="button"
          accessibilityState={{ disabled: !canSend }}
          accessibilityLabel={t('translations:chat_send')}
          testID="chat-send">
          <Icon icon={PaperPlaneTiltIcon} tone="primary-foreground" />
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  composer: {
    gap: space['2'],
    paddingTop: space['3'],
    paddingHorizontal: space['4'],
    borderTopWidth: 1,
    borderTopColor: color.border,
    backgroundColor: color.background,
  },
  answers: {
    flexGrow: 0,
    marginHorizontal: -space['4'],
  },
  // Three rows and a part of the next one, so it is seen that they scroll.
  answersRows: {
    maxHeight: control.xl * 3.5 + space['2'] * 3,
  },
  answersIn: {
    gap: space['2'],
    paddingHorizontal: space['4'],
  },
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  // A long one wraps inside its button, which is never wider than the row.
  answerWrapped: {
    maxWidth: '100%',
  },
  answer: {
    minHeight: control.xl,
    justifyContent: 'center',
    paddingHorizontal: space['4'],
    borderWidth: borderWidth.control,
    borderColor: color.input,
    borderRadius: radius.lg,
  },
  answerWords: {
    ...typeScale.h4,
    color: color.foreground,
  },
  order: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    paddingLeft: space['3'],
    borderRadius: radius.md,
    backgroundColor: color.muted,
  },
  orderWords: {
    ...typeScale.body,
    color: color.foreground,
    flex: 1,
  },
  writing: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space['2'],
  },
  input: {
    flex: 1,
    minHeight: control.xl,
    borderWidth: 1,
    borderColor: color.input,
    borderRadius: radius.md,
    paddingHorizontal: space['3'],
    paddingVertical: space['2'],
    fontSize: typeScale.body.fontSize,
    color: color.foreground,
  },
  square: {
    width: control.xl,
    height: control.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  send: {
    borderRadius: radius.lg,
    backgroundColor: color.primary,
  },
  off: {
    opacity: 0.5,
  },
});
