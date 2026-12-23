import React from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
// `import type`: a TypeScript type only, removed when the app is built.
import type { Icon as PhosphorIcon } from 'phosphor-react-native';
import { CurrencyEurIcon } from 'phosphor-react-native/src/icons/CurrencyEur';
import { DotsThreeIcon } from 'phosphor-react-native/src/icons/DotsThree';
import { GearSixIcon } from 'phosphor-react-native/src/icons/GearSix';
import { MapTrifoldIcon } from 'phosphor-react-native/src/icons/MapTrifold';
import { Icon } from '@app/components/Icon/Icon';
import { TabScreens } from '@app/navigation/tabs/types';
import { useChatUnseen } from '@app/hooks/useChat';
import { color, control, radius, space, typeScale } from '@app/styles/theme';

const TABS: Record<TabScreens, { icon: PhosphorIcon; label: string }> = {
  [TabScreens.Home]: { icon: MapTrifoldIcon, label: 'tab_map' },
  [TabScreens.Earnings]: { icon: CurrencyEurIcon, label: 'earnings' },
  [TabScreens.Settings]: { icon: GearSixIcon, label: 'settings' },
  [TabScreens.More]: { icon: DotsThreeIcon, label: 'tab_more' },
};

// The most a tab's word grows with the phone's letters: four Greek words share one row (AC-6).
const LABEL_MAX_SCALE = 1.2;

// Spec 0088 (AC-1 to AC-6): the four tabs at the bottom of the app.
export const TabBar = ({
  state,
  descriptors,
  navigation,
}: BottomTabBarProps) => {
  const { t } = useTranslation();
  const { bottom } = useSafeAreaInsets();
  // Spec 0034 (AC-12): worked out on the phone; a yes or no, never a count.
  const chatUnseen = useChatUnseen();

  // Home asks for no tabs while it shows an offer. Only the library's own bar reads this by itself.
  const { tabBarStyle } = descriptors[state.routes[state.index].key].options;
  // `flatten` turns any form of style into one plain object.
  if (StyleSheet.flatten(tabBarStyle as ViewStyle)?.display === 'none') {
    return null;
  }

  return (
    <View
      style={[styles.bar, { paddingBottom: bottom }]}
      accessibilityRole="tablist"
      testID="tab-bar">
      {state.routes.map((route, index) => {
        const { icon, label } = TABS[route.name as TabScreens];
        const open = state.index === index;
        const dot = route.name === TabScreens.More && chatUnseen;
        const tone = open ? 'foreground' : 'muted-foreground';
        const word = t(`translations:${label}`);
        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!open && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };
        return (
          <Pressable
            key={route.key}
            style={[styles.tab, open && styles.tabOpen]}
            onPress={onPress}
            // An iPhone's screen reader does not know `tab`; the library's own bar does the same.
            accessibilityRole={Platform.OS === 'ios' ? 'button' : 'tab'}
            accessibilityState={{ selected: open }}
            accessibilityLabel={
              dot ? `${word}, ${t('translations:chat_unread')}` : word
            }
            testID={`tab-${route.name}`}>
            <View>
              <Icon icon={icon} tone={tone} />
              {dot ? <View style={styles.dot} testID="tab-more-dot" /> : null}
            </View>
            <Text
              style={[styles.label, { color: color[tone] }]}
              maxFontSizeMultiplier={LABEL_MAX_SCALE}
              numberOfLines={1}
              adjustsFontSizeToFit>
              {word}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: color.card,
    borderTopWidth: 1,
    borderTopColor: color.border,
  },
  // The line on top is always there, so opening a tab moves nothing.
  tab: {
    flex: 1,
    height: control.bar,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space['1'],
    borderTopWidth: 2,
    borderTopColor: 'transparent',
  },
  tabOpen: {
    borderTopColor: color.foreground,
  },
  label: {
    ...typeScale.caption,
  },
  dot: {
    position: 'absolute',
    // The icon starts 9 under the bar's edge, and the design has the dot at 6.
    top: -3,
    right: -space['1'],
    width: 10,
    height: 10,
    borderRadius: radius.full,
    backgroundColor: color.destructive,
  },
});
