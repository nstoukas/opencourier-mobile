import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CaretDownIcon } from 'phosphor-react-native/src/icons/CaretDown';
import { CaretUpIcon } from 'phosphor-react-native/src/icons/CaretUp';
import { Icon } from '@app/components/Icon/Icon';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { pageStyles } from '@app/styles/page';
import { color, control, space, typeScale } from '@app/styles/theme';

type Props = {
  title: string;
  children: React.ReactNode;
  // Something the rider must not miss is inside (a new answer's id): the part opens by itself each time this
  // changes, also after the rider folded it. It never folds by itself.
  opensFor?: string;
  // Words on the title while it is folded: "New answer".
  news?: string;
  // Quiet words on the title, always: a day.
  note?: string;
  testID?: string;
};

// Spec 0089 (AC-19): a part of a long page, folded until the rider taps its title.
export const FoldedPart = ({
  title,
  children,
  opensFor,
  news,
  note,
  testID,
}: Props) => {
  const [open, setOpen] = useState(!!opensFor);
  useEffect(() => {
    if (opensFor) {
      setOpen(true);
    }
  }, [opensFor]);
  return (
    <View style={styles.part}>
      <Pressable
        style={styles.head}
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        testID={testID}>
        <Text style={styles.title}>{withRoomForAccent(title)}</Text>
        {note ? <Text style={pageStyles.small}>{note}</Text> : null}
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
