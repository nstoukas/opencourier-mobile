import React, { useEffect, useRef } from 'react';
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { Button } from '@app/components/Button/Button';
import { useKeyboardShown } from '@app/hooks/useKeyboardShown';
import { usePageBottom } from '@app/hooks/usePageBottom';
import { color, space } from '@app/styles/theme';

type Props = {
  children: React.ReactNode;
  // What came of the last send (a StatusBox): at the top, and scrolled into view when it appears.
  message?: React.ReactNode;
  // True while the rider writes a note that is the last thing on the page: its end stays above the keyboard.
  writingAtEnd?: boolean;
  // The one main button, always in reach at the bottom. Left out: nothing to do on this page.
  button?: {
    title: string;
    onPress: () => void;
    disabled?: boolean;
    // A spinner in place of the words, and no second tap.
    busy?: boolean;
  };
};

// Spec 0089 (AC-5): a page whose main button stands at the bottom, above the keyboard. The rest scrolls.
export const FormPage = ({
  children,
  message,
  writingAtEnd = false,
  button,
}: Props) => {
  const scroll = useRef<ScrollView>(null);
  const hasMessage = !!message;
  useEffect(() => {
    if (hasMessage) {
      scroll.current?.scrollTo({ y: 0 });
    }
  }, [hasMessage]);
  const showEnd = () => {
    // Never away from a message that has just appeared at the top.
    if (writingAtEnd && !hasMessage) {
      scroll.current?.scrollToEnd({ animated: true });
    }
  };
  const bottom = usePageBottom();
  const keyboardShown = useKeyboardShown();
  const { fontScale } = useWindowDimensions();
  // Large letters and the keyboard together leave no room for a fixed button: it goes to the end of the page.
  const buttonScrolls = keyboardShown && fontScale > 1.3;

  const mainButton = button ? (
    <Button
      title={button.title}
      onPress={button.onPress}
      disabled={button.disabled || button.busy}
      isLoading={button.busy}
      // The spinner has no words of its own.
      accessibilityLabel={button.title}
    />
  ) : null;

  return (
    // Android 15 draws edge to edge, so padding is needed on Android too (row 114).
    <KeyboardAvoidingView style={styles.fill} behavior="padding">
      <ScrollView
        ref={scroll}
        style={styles.fill}
        contentContainerStyle={[
          styles.content,
          // With no footer, the page itself leaves room for the phone's own strip.
          !button && { paddingBottom: bottom + space['4'] },
        ]}
        // A tap on a button counts at once, and does not only close the keyboard.
        keyboardShouldPersistTaps="handled"
        // The keyboard came. Not when the note grows: the phone follows the caret itself, and a rider who
        // adds a line at the top of a long note must not be thrown to its end.
        onLayout={showEnd}>
        {message}
        {children}
        {buttonScrolls ? mainButton : null}
      </ScrollView>
      {buttonScrolls || !button ? null : (
        <View
          style={[
            styles.footer,
            { paddingBottom: (keyboardShown ? 0 : bottom) + space['3'] },
          ]}
          testID="form-footer">
          {mainButton}
        </View>
      )}
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  content: {
    // Lets an EmptyPage stand in the middle.
    flexGrow: 1,
    gap: space['4'],
    padding: space['4'],
  },
  footer: {
    paddingTop: space['3'],
    paddingHorizontal: space['4'],
    borderTopWidth: 1,
    borderTopColor: color.border,
    backgroundColor: color.background,
  },
});
