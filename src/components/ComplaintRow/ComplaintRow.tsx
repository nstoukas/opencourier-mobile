import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CaretRightIcon } from 'phosphor-react-native/src/icons/CaretRight';
import { Icon } from '@app/components/Icon/Icon';
import { Tag } from '@app/components/Tag/Tag';
import { pageStyles } from '@app/styles/page';
import { color, control, space, typeScale } from '@app/styles/theme';
import { Complaint } from '@app/types/types';
import {
  COMPLAINT_STATE_KEYS,
  complaintDay,
  complaintStateOf,
  complaintWhoKey,
} from '@app/utilities/complaints';
import { withRoomForAccent } from '@app/utilities/leadingAccent';

type Props = { complaint: Complaint; onPress: () => void };

// Spec 0092 (AC-14): one complaint in the list. The finding itself stands on its page only.
export const ComplaintRow = ({ complaint, onPress }: Props) => {
  const { t } = useTranslation();
  const state = complaintStateOf(complaint);
  const who = t(complaintWhoKey(complaint));
  const job = t('translations:complaint_job_line', {
    restaurant: complaint.delivery.pickupName,
    // The day it was filed, which is the order of the list.
    day: complaintDay(complaint.createdAt),
  });
  const stateWords = t(COMPLAINT_STATE_KEYS[state]);
  return (
    <Pressable
      style={styles.row}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[who, job, stateWords].join(', ')}
      testID={`complaint-${complaint.id}`}>
      <View style={styles.words}>
        <Text style={styles.who}>{withRoomForAccent(who)}</Text>
        <Text style={pageStyles.small}>{withRoomForAccent(job)}</Text>
        <Tag tone={state === 'reply' ? 'yellow' : 'quiet'} text={stateWords} />
      </View>
      <Icon icon={CaretRightIcon} size={20} tone="muted-foreground" />
    </Pressable>
  );
};

const styles = StyleSheet.create({
  row: {
    minHeight: control.bar,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    paddingBottom: space['4'],
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  words: {
    flex: 1,
    gap: space['1'],
  },
  who: {
    ...typeScale.h4,
    color: color.foreground,
  },
});
