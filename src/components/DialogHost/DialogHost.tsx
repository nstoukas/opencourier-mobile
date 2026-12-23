import React, { useEffect, useRef } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, ButtonType } from '@app/components/Button/Button';
import { Icon } from '@app/components/Icon/Icon';
import {
  DialogButton,
  dismissDialog,
  pressDialogButton,
  useOpenDialog,
} from '@app/services/dialog';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { color, radius, shadow, space, typeScale } from '@app/styles/theme';

// A tap this soon after a dialog appears was meant for what stood there before.
export const DIALOG_GUARD_MS = 300;

const LOOK_OF: Record<NonNullable<DialogButton['tone']>, ButtonType> = {
  cancel: ButtonType.white,
  quiet: ButtonType.white,
  destructive: ButtonType.red,
  online: ButtonType.green,
  lastCall: ButtonType.yellow,
};

// Spec 0086 (AC-17, AC-18): draws the dialog `showDialog` asked for. Mounted once, in App. A `Modal`, so
// it stands over an open sheet too and Android's back button reaches it.
export const DialogHost = () => {
  const { t } = useTranslation();
  const dialog = useOpenDialog();
  const { height } = useWindowDimensions();
  const shownAt = useRef(0);
  const id = dialog?.id;
  useEffect(() => {
    shownAt.current = Date.now();
  }, [id]);

  if (!dialog) {
    return null;
  }
  const { icon, title, body } = dialog;
  const buttons = dialog.buttons ?? [{ text: t('translations:cancelled_ok') }];
  const tooSoon = () => Date.now() - shownAt.current < DIALOG_GUARD_MS;
  const dismiss = () => {
    if (!tooSoon()) {
      dismissDialog(dialog);
    }
  };

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={dismiss}>
      <View style={styles.screen}>
        {/* Behind the box, so a tap on the box itself never closes it. */}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={dismiss}
          accessible={false}
          testID="dialog-outside"
        />
        <View
          style={[styles.box, { maxHeight: height * 0.88 }]}
          accessibilityViewIsModal
          testID="dialog">
          <ScrollView style={styles.words}>
            {icon ? <Icon icon={icon} size={32} style={styles.icon} /> : null}
            {title ? (
              <Text style={styles.title} accessibilityRole="header">
                {withRoomForAccent(title)}
              </Text>
            ) : null}
            {body ? (
              <Text style={[styles.body, !!title && styles.bodyUnderTitle]}>
                {withRoomForAccent(body)}
              </Text>
            ) : null}
          </ScrollView>
          {buttons.map((button, index) => (
            <Button
              key={index}
              type={button.tone ? LOOK_OF[button.tone] : ButtonType.black}
              title={button.text}
              onPress={() => {
                if (!tooSoon()) {
                  pressDialogButton(dialog.id, button);
                }
              }}
            />
          ))}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'center',
    padding: space['4'],
    backgroundColor: color.overlay,
  },
  box: {
    padding: space['6'],
    gap: space['2'],
    borderRadius: radius.xl,
    backgroundColor: color.card,
    ...shadow.md,
  },
  // Gives way first, so the buttons stay in reach with large letters.
  words: {
    flexGrow: 0,
    flexShrink: 1,
    marginBottom: space['2'],
  },
  icon: {
    alignSelf: 'flex-start',
    marginBottom: space['3'],
  },
  title: {
    ...typeScale.h3,
    color: color.foreground,
  },
  body: {
    ...typeScale.body,
    color: color.foreground,
  },
  bodyUnderTitle: {
    marginTop: space['3'],
  },
});
