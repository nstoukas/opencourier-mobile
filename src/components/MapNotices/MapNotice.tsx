import { showDialog } from '@app/services/dialog';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CaretRightIcon } from 'phosphor-react-native/src/icons/CaretRight';
import { XIcon } from 'phosphor-react-native/src/icons/X';
import { Icon } from '@app/components/Icon/Icon';
import { HomeNotice, NoticeTone } from '@app/utilities/homeNotices';
import {
  color,
  ColorName,
  control,
  radius,
  shadow,
  space,
  typeScale,
  withAlpha,
} from '@app/styles/theme';

type Look = {
  background: string;
  border: string;
  text: ColorName;
  icon: ColorName;
};

export const NOTICE_LOOKS: Record<NoticeTone, Look> = {
  sos: {
    background: color.destructive,
    border: color.destructive,
    text: 'destructive-foreground',
    icon: 'destructive-foreground',
  },
  red: {
    background: color['destructive-soft'],
    border: color.destructive,
    text: 'foreground',
    icon: 'destructive',
  },
  yellow: {
    background: color.warning,
    border: withAlpha(color['warning-foreground'], 0.4),
    text: 'warning-foreground',
    icon: 'warning-foreground',
  },
  blue: {
    background: color['info-soft'],
    border: color.info,
    text: 'foreground',
    icon: 'info',
  },
  green: {
    background: color['success-soft'],
    border: color.success,
    text: 'foreground',
    icon: 'success',
  },
};

// Spec 0084 (AC-12): one notice. The words are the button when a tap does something; the cross is a
// button of its own, so reading a long line never dismisses it (AC-14).
export const MapNotice = ({ notice }: { notice: HomeNotice }) => {
  const { t } = useTranslation();
  const look = NOTICE_LOOKS[notice.tone];
  const { title, line, onOpen, onDismiss } = notice;
  const onPress =
    onOpen ??
    (notice.tapToRead && line
      ? () => showDialog({ title, body: line })
      : undefined);

  // A notice a tap does nothing on is a plain view, or a screen reader would call it "disabled".
  const Body: React.ElementType = onPress ? Pressable : View;

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: look.background, borderColor: look.border },
      ]}
      accessibilityRole={notice.isAlert ? 'alert' : undefined}
      testID={`notice-${notice.kind}`}>
      <Body
        style={styles.body}
        onPress={onPress}
        accessible
        accessibilityRole={onPress ? 'button' : 'text'}
        accessibilityLabel={line ? `${title}. ${line}` : title}
        testID={`notice-${notice.kind}-body`}>
        <Icon icon={notice.icon} tone={look.icon} />
        <View style={styles.words}>
          <Text style={[styles.title, { color: color[look.text] }]}>
            {title}
          </Text>
          {line ? (
            <Text
              style={[styles.line, { color: color[look.text] }]}
              numberOfLines={1}>
              {line}
            </Text>
          ) : null}
        </View>
        {onOpen ? (
          <Icon icon={CaretRightIcon} size={20} tone={look.text} />
        ) : null}
      </Body>
      {onDismiss ? (
        <Pressable
          style={styles.cross}
          onPress={onDismiss}
          accessibilityRole="button"
          accessibilityLabel={t('translations:notice_dismiss', { title })}
          testID={`notice-${notice.kind}-dismiss`}>
          <Icon icon={XIcon} size={20} tone={look.text} />
        </Pressable>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    minHeight: control.xl,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radius.xl,
    ...shadow.md,
  },
  body: {
    flex: 1,
    minHeight: control.xl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    paddingHorizontal: space['4'],
    paddingVertical: space['1.5'],
  },
  words: {
    flex: 1,
  },
  title: {
    ...typeScale.h4,
    lineHeight: 20,
  },
  line: {
    ...typeScale['body-sm'],
  },
  cross: {
    width: control.xl,
    height: control.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
