import React from 'react';
import { StyleProp, StyleSheet, Text, TextStyle } from 'react-native';
import { useTranslation } from 'react-i18next';
import { color } from '@app/styles/theme';
import { CaseWords } from '@app/utilities/caseWords';

// Spec 0078 (AC-7): someone's own words in a complaint or a review request, or "(text erased)" where they were.
// Nothing at all when nobody wrote there.
export const CaseText = ({
  words,
  style,
  numberOfLines,
}: {
  words: CaseWords | null;
  style: StyleProp<TextStyle>;
  numberOfLines?: number;
}) => {
  const { t } = useTranslation();
  if (!words) {
    return null;
  }
  return (
    <Text
      style={[style, words.erased && styles.erased]}
      numberOfLines={numberOfLines}>
      {words.erased ? t('translations:text_erased') : words.text}
    </Text>
  );
};

const styles = StyleSheet.create({
  erased: {
    color: color['muted-foreground'],
  },
});
