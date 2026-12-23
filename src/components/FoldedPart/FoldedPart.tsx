import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CaretDownIcon } from 'phosphor-react-native/src/icons/CaretDown';
import { CaretUpIcon } from 'phosphor-react-native/src/icons/CaretUp';
import { Icon } from '@app/components/Icon/Icon';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { color, control, space, typeScale } from '@app/styles/theme';

type Props = {
  title: string;
  children: React.ReactNode;
  // Something new is inside ("New answer"): the part opens by itself, and the words stay on its title when
  // the rider folds it.
  news?: string;
  testID?: string;
};

// Spec 0089 (AC-19): a part of a long page, folded until the rider taps its title.
export const FoldedPart = ({ title, children, news, testID }: Props) => {
  // null until the rider has tapped: `news` may only be known once a list has loaded.
  const [tapped, setTapped] = useState<boolean | null>(null);
  const open = tapped ?? !!news;
  return (
    <View style={styles.part}>
      <Pressable
        style={styles.head}
        onPress={() => setTapped(!open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        testID={testID}>
        <Text style={styles.title}>{withRoomForAccent(title)}</Text>
        {news && !open ? <Text style={styles.news}>{news}</Text> : null}
        <Icon icon={open ? CaretUpIcon : CaretDownIcon} size={20} />
      </Pressable>
      {open ? <View style={styles.inside}>{children}</View> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  part: {
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  head: {
    minHeight: control.bar,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    paddingHorizontal: space['4'],
    paddingVertical: space['2'],
  },
  title: {
    ...typeScale.h4,
    color: color.foreground,
    flex: 1,
  },
  news: {
    ...typeScale['body-sm'],
    color: color.success,
    flexShrink: 1,
  },
  inside: {
    gap: space['3'],
    paddingHorizontal: space['4'],
    paddingBottom: space['4'],
  },
});
