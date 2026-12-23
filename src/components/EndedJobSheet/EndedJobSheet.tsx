import React, { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { JobSheet } from '@app/components/JobSheet/JobSheet';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { color, space, typeScale } from '@app/styles/theme';

type Props = {
  title: string;
  // The pay first, then which order it was and what else there is to know. Empty lines are left out.
  // No pay, no block: the question about the food asks and nothing else.
  pay?: string;
  lines?: string[];
  children?: ReactNode;
  footer: ReactNode;
  // The cross and Android's back: Later, never an answer.
  onLater: () => void;
  // Android's back, when it only goes one step back inside the sheet.
  onBack?: () => void;
  // While an answer is on its way.
  busy?: boolean;
  testID: string;
};

// Spec 0087: the sheet both cards of a job that ended without the rider share.
export const EndedJobSheet = ({
  title,
  pay,
  lines = [],
  children,
  footer,
  onLater,
  onBack,
  busy = false,
  testID,
}: Props) => {
  const { t } = useTranslation();
  return (
    <JobSheet
      visible
      title={title}
      onClose={onLater}
      onBack={onBack}
      closeLabel={t('translations:cancelled_later')}
      closeDisabled={busy}
      closesOutside={false}
      footer={footer}
      testID={testID}>
      <View style={styles.content}>
        {/* Read out as an alert when the sheet opens. */}
        {pay ? (
          <View accessibilityRole="alert">
            <Text style={styles.pay}>{withRoomForAccent(pay)}</Text>
            {lines.filter(Boolean).map(line => (
              <Text key={line} style={styles.line}>
                {withRoomForAccent(line)}
              </Text>
            ))}
          </View>
        ) : null}
        {children}
      </View>
    </JobSheet>
  );
};

const styles = StyleSheet.create({
  content: {
    paddingTop: space['4'],
    gap: space['4'],
  },
  pay: {
    ...typeScale.h3,
    color: color.foreground,
  },
  line: {
    ...typeScale.body,
    color: color.foreground,
  },
});
