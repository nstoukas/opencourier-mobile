import React, { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ListIcon } from 'phosphor-react-native/src/icons/List';
import { CaretDownIcon } from 'phosphor-react-native/src/icons/CaretDown';
import { Icon } from '@app/components/Icon/Icon';
import { StatusDot } from '@app/components/HomeBar/StatusDot';
import { ShiftFigures } from '@app/components/HomeBar/ShiftFigures';
import { UserStatus } from '@app/types/types';
import {
  color,
  control,
  radius,
  shadow,
  space,
  typeScale,
} from '@app/styles/theme';

type Props = {
  userStatus: UserStatus;
  // Opens the side menu, until row 312 brings the tabs.
  onMenu: () => void;
  // Opens the sheet with the status choices.
  onStatus: () => void;
  // Whether Home is the screen in front: the shift's figures are asked for only then.
  inFront: boolean;
  // The SOS button, to the right of the bar (spec 0022, AC-1).
  sosAction?: ReactNode;
  // The notices, under the bar.
  children?: ReactNode;
  // Called with the height from the top of the screen to the bottom of the last notice, so the
  // map's fit keeps pins out from under it.
  onHeight?: (height: number) => void;
};

// Spec 0084 (AC-2): what floats at the top of home. The bar says the rider's own status and their
// open shift; it never says anything about the network (AC-16).
export const HomeBar = ({
  userStatus,
  onMenu,
  onStatus,
  inFront,
  sosAction,
  children,
  onHeight,
}: Props) => {
  const { t } = useTranslation();
  const { top } = useSafeAreaInsets();
  return (
    <View
      style={[styles.container, { paddingTop: top + space['2'] }]}
      testID="home-bar"
      // "box-none": the empty room around the bar lets a tap through to the map.
      pointerEvents="box-none"
      onLayout={event => onHeight?.(event.nativeEvent.layout.height)}>
      <View style={styles.row} pointerEvents="box-none">
        <View style={styles.bar}>
          <Pressable
            style={styles.menu}
            onPress={onMenu}
            accessibilityRole="button"
            accessibilityLabel={t('translations:menu_button_a11y_plain')}
            testID="home-menu-button">
            <Icon icon={ListIcon} />
          </Pressable>
          {/* The words wrap under each other when they don't fit side by side (AC-10). */}
          <View style={styles.words}>
            <Pressable
              style={styles.status}
              onPress={onStatus}
              accessibilityRole="button"
              accessibilityLabel={t(`translations:${userStatus.toLowerCase()}`)}
              accessibilityHint={t('translations:status_change_hint')}
              testID="home-status-button">
              <StatusDot status={userStatus} />
              <Text style={styles.statusText}>
                {/* Last call has a short word of its own, so the Greek fits. */}
                {t(
                  userStatus === UserStatus.LastCall
                    ? 'translations:last_call_tag'
                    : `translations:${userStatus.toLowerCase()}`,
                )}
              </Text>
              <Icon icon={CaretDownIcon} size={16} tone="muted-foreground" />
            </Pressable>
            <ShiftFigures inFront={inFront} />
          </View>
        </View>
        {sosAction}
      </View>
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: space['2'],
    gap: space['2'],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space['2'],
  },
  bar: {
    flex: 1,
    minHeight: control.bar,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: space['1'],
    paddingLeft: space['1'],
    paddingRight: space['3'],
    borderRadius: radius.xl,
    backgroundColor: color.popover,
    ...shadow.md,
  },
  menu: {
    width: control.xl,
    height: control.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // `flexWrap` moves the figures to a second row when the first is full.
  words: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space['2'],
  },
  status: {
    minHeight: control.xl,
    // Never wider than its row: a very large word wraps instead of leaving the bar.
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['2'],
    paddingLeft: space['1'],
  },
  statusText: {
    ...typeScale['button-lg'],
    flexShrink: 1,
    color: color.foreground,
  },
});
