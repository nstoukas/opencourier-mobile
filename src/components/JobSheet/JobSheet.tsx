import React, { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardShown } from '@app/hooks/useKeyboardShown';
import { Icon } from '@app/components/Icon/Icon';
import { XIcon } from 'phosphor-react-native/src/icons/X';
import { color, control, radius, space, typeScale } from '@app/styles/theme';

// Spec 0086 (AC-13): the most of the screen a sheet takes.
const SHEET_MAX_SHARE = 0.88;

type Props = {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  // Buttons under the scrolling part, always on screen (spec 0087).
  footer?: ReactNode;
  // What a screen reader hears for the cross.
  closeLabel?: string;
  // Off while an answer is on its way: neither the cross nor Android's back does anything.
  closeDisabled?: boolean;
  // False for a sheet too important to lose to a brush: a tap outside does nothing.
  closesOutside?: boolean;
  // Android's back, when it means something other than the cross.
  onBack?: () => void;
  testID?: string;
};

// A sheet that slides up over the job card (spec 0021): the notes and the
// items open in one, so the card itself keeps them to a single line. A tap
// on the dimmed map behind, the close button or Android's back closes it.
export const JobSheet = ({
  visible,
  title,
  onClose,
  children,
  footer,
  closeLabel,
  closeDisabled = false,
  closesOutside = true,
  onBack,
  testID,
}: Props) => {
  const { t } = useTranslation();
  const { top, bottom } = useSafeAreaInsets();
  // Row 217: the window's current height, so the cap follows a resize.
  const { height: windowHeight } = useWindowDimensions();
  const keyboardShown = useKeyboardShown();
  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="slide"
      onRequestClose={closeDisabled ? undefined : onBack ?? onClose}>
      {/* Lifts the sheet above the keyboard. */}
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        {closesOutside ? (
          <Pressable
            style={[styles.backdrop, { minHeight: top }]}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t('translations:close')}
          />
        ) : (
          <View style={[styles.backdrop, { minHeight: top }]} />
        )}
        <View
          style={[
            styles.sheet,
            {
              maxHeight: windowHeight * SHEET_MAX_SHARE,
              // The keyboard covers the phone's own bottom strip.
              paddingBottom: (keyboardShown ? 0 : bottom) + space['4'],
            },
          ]}
          testID={testID}>
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header">
              {title}
            </Text>
            <TouchableOpacity
              style={styles.close}
              onPress={onClose}
              disabled={closeDisabled}
              accessibilityRole="button"
              accessibilityState={{ disabled: closeDisabled }}
              accessibilityLabel={closeLabel ?? t('translations:close')}>
              <Icon icon={XIcon} />
            </TouchableOpacity>
          </View>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.content}
            // With the keyboard open, a button in here answers the first tap.
            keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  // Dims all of the screen, the sheet's round corners included.
  fill: {
    flex: 1,
    backgroundColor: color.overlay,
  },
  // Never under the status bar's height, so a sheet pushed up by the keyboard stays below the clock.
  backdrop: {
    flex: 1,
  },
  sheet: {
    // Gives way to the keyboard.
    flexShrink: 1,
    backgroundColor: color.card,
    borderTopLeftRadius: radius['2xl'],
    borderTopRightRadius: radius['2xl'],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: control.bar,
    paddingLeft: space['4'],
    paddingRight: space['2'],
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  // Gives way when the sheet is at its limit, so the title and its cross stay.
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  footer: {
    gap: space['3'],
    paddingHorizontal: space['4'],
    paddingTop: space['3'],
  },
  content: {
    paddingHorizontal: space['4'],
  },
  title: {
    ...typeScale.h3,
    flexShrink: 1,
    color: color.foreground,
  },
  close: {
    width: control.xl,
    height: control.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
