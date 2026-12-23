import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CaretRightIcon } from 'phosphor-react-native/src/icons/CaretRight';
import { DotsThreeIcon } from 'phosphor-react-native/src/icons/DotsThree';
import { Icon } from '@app/components/Icon/Icon';
import { JobAction } from '@app/components/JobFooter/useJobActions';
import { JobSheet } from '@app/components/JobSheet/JobSheet';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import {
  borderWidth,
  color,
  control,
  radius,
  space,
  typeScale,
} from '@app/styles/theme';

const ActionRow = ({
  action,
  onPress,
}: {
  action: JobAction;
  onPress: () => void;
}) => (
  <TouchableOpacity
    style={styles.row}
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel={
      action.line ? `${action.label}. ${action.line}` : action.label
    }
    testID={`job-action-${action.key}`}>
    <Icon icon={action.icon} />
    <View style={styles.words}>
      <Text style={styles.label}>{withRoomForAccent(action.label)}</Text>
      {action.line ? <Text style={styles.line}>{action.line}</Text> : null}
    </View>
    {action.dot ? (
      <View style={styles.rowDot} testID={`job-action-${action.key}-dot`} />
    ) : null}
    <Icon icon={CaretRightIcon} size={20} tone="muted-foreground" />
  </TouchableOpacity>
);

// Row 138 and spec 0086 (AC-13): the job's small actions behind one ⋯ button, as a list of rows. Its dot
// says dispatch wrote something new.
export const JobActionsButton = ({ actions }: { actions: JobAction[] }) => {
  const { t } = useTranslation();
  // Whether the sheet is open. `useState` keeps it across redraws.
  const [open, setOpen] = useState(false);
  // With no actions left the sheet closes, so it cannot reopen by itself when they return (review).
  useEffect(() => {
    if (actions.length === 0) {
      setOpen(false);
    }
  }, [actions.length]);

  if (actions.length === 0) {
    return null;
  }
  const unread = actions.some(action => action.dot);

  return (
    <>
      <TouchableOpacity
        style={styles.button}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={
          unread
            ? t('translations:job_actions_button_unread')
            : t('translations:job_actions_button')
        }
        testID="job-actions-button">
        <Icon icon={DotsThreeIcon} size={24} weight="bold" />
        {unread ? (
          <View style={styles.dot} testID="job-actions-button-dot" />
        ) : null}
      </TouchableOpacity>
      <JobSheet
        visible={open}
        title={t('translations:job_actions_title')}
        onClose={() => setOpen(false)}
        testID="job-actions-sheet">
        {actions.map(action => (
          <ActionRow
            key={action.key}
            action={action}
            onPress={() => {
              // Close first, so a screen or a question the action opens is not under the sheet.
              setOpen(false);
              action.onPress();
            }}
          />
        ))}
      </JobSheet>
    </>
  );
};

const styles = StyleSheet.create({
  // As high as the button beside it.
  button: {
    width: control.xl,
    height: control.xl,
    borderRadius: radius.xl,
    borderWidth: borderWidth.control,
    borderColor: color.input,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 10,
    height: 10,
    borderRadius: radius.full,
    backgroundColor: color.destructive,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    minHeight: control.bar,
    paddingVertical: space['2'],
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  words: {
    flex: 1,
  },
  label: {
    ...typeScale.body,
    color: color.foreground,
  },
  line: {
    ...typeScale['body-sm'],
    color: color['muted-foreground'],
  },
  rowDot: {
    width: 10,
    height: 10,
    borderRadius: radius.full,
    backgroundColor: color.destructive,
  },
});
