import React, { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import { WarningCircleIcon } from 'phosphor-react-native/src/icons/WarningCircle';
import { Icon } from '@app/components/Icon/Icon';
import { AnswerProblem } from '@app/services/offerAnswerResult';
import { color, radius, space, typeScale } from '@app/styles/theme';

// The problem a screen reader last heard, so paging away and back does not say it again.
let lastSaid: AnswerProblem | null = null;

// Spec 0085 (AC-9): why the rider's answer did not count, on the offer itself. A phone pop up would cover
// the offer while its seconds run.
export const OfferAnswerError = ({ problem }: { problem: AnswerProblem }) => {
  // Read out once, when it appears; a new failure is a new object, so it is read out again.
  useEffect(() => {
    if (lastSaid === problem) {
      return;
    }
    lastSaid = problem;
    AccessibilityInfo.announceForAccessibility(
      problem.line ? `${problem.title}. ${problem.line}` : problem.title,
    );
  }, [problem]);

  return (
    <View style={styles.box} accessible testID="offer-answer-error">
      <Icon icon={WarningCircleIcon} tone="destructive" />
      <View style={styles.words}>
        <Text style={styles.title}>{problem.title}</Text>
        {problem.line ? <Text style={styles.line}>{problem.line}</Text> : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space['3'],
    marginHorizontal: space['4'],
    marginBottom: space['3'],
    padding: space['3'],
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: color.destructive,
    backgroundColor: color['destructive-soft'],
  },
  words: {
    flex: 1,
  },
  title: {
    ...typeScale.h4,
    color: color.foreground,
  },
  line: {
    ...typeScale['body-sm'],
    color: color.foreground,
  },
});
