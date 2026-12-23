import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
// `import type`: a TypeScript type only, removed when the app is built.
import type { Icon as PhosphorIcon } from 'phosphor-react-native';
import { Button, ButtonType } from '@app/components/Button/Button';
import { Icon } from '@app/components/Icon/Icon';
import { useAnnounce } from '@app/hooks/useAnnounce';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { color, space, typeScale } from '@app/styles/theme';

type Props = {
  icon: PhosphorIcon;
  title: string;
  line?: string;
  // `busy`: a spinner in place of the words, and no second tap.
  button?: { title: string; onPress: () => void; busy?: boolean };
  // Another button, under the first.
  children?: React.ReactNode;
  testID?: string;
};

// Spec 0089 (AC-7): a page with one thing to say: nothing here, did not load, or done.
export const EmptyPage = ({
  icon,
  title,
  line,
  button,
  children,
  testID,
}: Props) => {
  useAnnounce(line ? `${title}. ${line}` : title);
  return (
    <View style={styles.page} accessibilityLiveRegion="polite" testID={testID}>
      <Icon icon={icon} size={32} tone="muted-foreground" />
      <Text style={styles.title} accessibilityRole="header">
        {withRoomForAccent(title)}
      </Text>
      {line ? <Text style={styles.line}>{withRoomForAccent(line)}</Text> : null}
      {button ? (
        <Button
          type={ButtonType.white}
          title={button.title}
          onPress={button.onPress}
          disabled={button.busy}
          isLoading={button.busy}
          accessibilityLabel={button.title}
        />
      ) : null}
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  page: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space['3'],
    paddingHorizontal: space['8'],
    paddingVertical: space['12'],
  },
  title: {
    ...typeScale.h3,
    color: color.foreground,
    textAlign: 'center',
  },
  line: {
    ...typeScale.body,
    color: color['muted-foreground'],
    textAlign: 'center',
  },
});
