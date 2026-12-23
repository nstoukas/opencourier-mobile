import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { color, control, radius, space } from '@app/styles/theme';

// Spec 0090 (AC-9): where a list will stand, while it is read for the first time. Still, no motion.
export const LoadingBlocks = () => {
  const { t } = useTranslation();
  return (
    <View
      style={styles.blocks}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('translations:loading')}
      testID="loading-blocks">
      {[1, 2, 3, 4, 5].map(block => (
        <View key={block} style={styles.block} />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  blocks: {
    gap: space['4'],
    padding: space['4'],
  },
  block: {
    height: control.xl,
    borderRadius: radius.lg,
    backgroundColor: color.muted,
  },
});
