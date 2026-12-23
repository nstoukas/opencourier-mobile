import React from 'react';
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
  // The one main button, always in reach at the bottom.
  button: {
    title: string;
    onPress: () => void;
    disabled?: boolean;
    // A spinner in place of the words, and no second tap.
    busy?: boolean;
  };
};

// Spec 0089 (AC-5): a page whose main button stands at the bottom, above the keyboard. The rest scrolls.
export const FormPage = ({ children, button }: Props) => {
  const bottom = usePageBottom();
  const keyboardShown = useKeyboardShown();
  const { fontScale } = useWindowDimensions();
  // Large letters and the keyboard together leave no room for a fixed button: it goes to the end of the page.
  const buttonScrolls = keyboardShown && fontScale > 1.3;

  const mainButton = (
    <Button
      title={button.title}
      onPress={button.onPress}
      disabled={button.disabled || button.busy}
      isLoading={button.busy}
      // The spinner has no words of its own.
      accessibilityLabel={button.title}
    />
  );

  return (
    // Android 15 draws edge to edge, so padding is needed on Android too (row 114).
    <KeyboardAvoidingView style={styles.fill} behavior="padding">
      <ScrollView
        style={styles.fill}
        contentContainerStyle={styles.content}
        // A tap on a button counts at once, and does not only close the keyboard.
        keyboardShouldPersistTaps="handled">
        {children}
        {buttonScrolls ? mainButton : null}
      </ScrollView>
      {buttonScrolls ? null : (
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
