import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ArrowLeftIcon } from 'phosphor-react-native/src/icons/ArrowLeft';
import { Icon } from '@app/components/Icon/Icon';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { color, control, space, typeScale } from '@app/styles/theme';

type Props = {
  title: string;
  // Left out on a tab, which has nowhere to go back to.
  onBack?: () => void;
  // At the other end: one icon button.
  end?: React.ReactNode;
};

// Spec 0089 (AC-1): the top of every screen but the map: Back, the title, a line under them.
export const ScreenHeader = ({ title, onBack, end }: Props) => {
  const { t } = useTranslation();
  return (
    <View style={styles.header}>
      {onBack ? (
        <Pressable
          style={styles.back}
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={t('translations:back')}
          testID="screen-back">
          <Icon icon={ArrowLeftIcon} />
        </Pressable>
      ) : null}
      <Text
        style={[styles.title, !onBack && styles.titleAlone]}
        accessibilityRole="header">
        {withRoomForAccent(title)}
      </Text>
      {end}
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    minHeight: control.bar,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: space['4'],
    paddingVertical: space['1'],
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  back: {
    width: control.xl,
    height: control.xl,
    marginLeft: space['1'],
    marginRight: space['2'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...typeScale.h3,
    color: color.foreground,
    flex: 1,
  },
  titleAlone: {
    marginLeft: space['4'],
  },
});
