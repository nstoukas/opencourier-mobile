import React from 'react';
import { StyleSheet, View } from 'react-native';
import { UserStatus } from '@app/types/types';
import { color, radius, withAlpha } from '@app/styles/theme';

const FILL: Record<UserStatus, string> = {
  [UserStatus.Online]: color.success,
  [UserStatus.LastCall]: color.warning,
  [UserStatus.Offline]: color.destructive,
};

// The status colour beside its word: the word says it, so the dot is not read out.
export const StatusDot = ({ status }: { status: UserStatus }) => (
  <View
    style={[
      styles.dot,
      { backgroundColor: FILL[status] },
      status === UserStatus.LastCall && styles.edge,
    ]}
    testID={`status-dot-${status}`}
  />
);

const styles = StyleSheet.create({
  dot: {
    width: 12,
    height: 12,
    borderRadius: radius.full,
  },
  // A thin edge, so the pale yellow shows on white.
  edge: {
    borderWidth: 1,
    borderColor: withAlpha(color['warning-foreground'], 0.35),
  },
});
