import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CheckCircleIcon } from 'phosphor-react-native/src/icons/CheckCircle';
import { CloudSlashIcon } from 'phosphor-react-native/src/icons/CloudSlash';
import { GpsSlashIcon } from 'phosphor-react-native/src/icons/GpsSlash';
import { ShieldCheckIcon } from 'phosphor-react-native/src/icons/ShieldCheck';
import { Icon } from '@app/components/Icon/Icon';
import { useAnnounce } from '@app/hooks/useAnnounce';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { SosState } from '@app/utilities/sosState';
import { color, space, typeScale } from '@app/styles/theme';

const SIGN_SIZE = 48;

// `null` for a sign: something is on its way, so a spinner turns there.
const LOOKS = {
  closedByCoop: {
    icon: ShieldCheckIcon,
    title: 'sos_ended_by_coop',
    line: 'sos_ended_line',
  },
  noSignal: {
    icon: CloudSlashIcon,
    title: 'sos_no_signal_title',
    line: 'sos_no_signal_line',
  },
  alerting: {
    icon: null,
    title: 'sos_alerting',
    line: 'sos_alerting_line',
  },
  alertedNoLocation: {
    icon: GpsSlashIcon,
    title: 'sos_alerted',
    line: 'sos_no_location',
  },
  alertedWaiting: {
    icon: CheckCircleIcon,
    title: 'sos_alerted',
    line: 'sos_no_signal_line',
  },
  alertedFinding: {
    icon: CheckCircleIcon,
    title: 'sos_alerted',
    line: 'sos_finding_line',
  },
  alerted: {
    icon: CheckCircleIcon,
    title: 'sos_alerted',
    line: 'sos_sharing_note',
  },
} as const;

type Props = { state: SosState; pointsWaiting: boolean };

// Spec 0093 (AC-1): a large sign, what is happening, and one line. Read out when it changes.
export const SosStateView = ({ state, pointsWaiting }: Props) => {
  const { t } = useTranslation();
  const look = LOOKS[state];
  const title = t(`translations:${look.title}`);
  // Before the phone has read a position there is none to keep: only the alert itself waits.
  const line = t(
    `translations:${
      state === 'noSignal' && !pointsWaiting
        ? 'sos_no_signal_no_position'
        : look.line
    }`,
  );
  useAnnounce(`${title}. ${line}`);
  return (
    <View
      style={styles.state}
      accessibilityLiveRegion="polite"
      testID={`sos-state-${state}`}>
      {look.icon ? (
        <Icon icon={look.icon} size={SIGN_SIZE} />
      ) : (
        <View style={styles.spinner}>
          <ActivityIndicator size="large" color={color.foreground} />
        </View>
      )}
      <Text style={styles.title} accessibilityRole="header">
        {withRoomForAccent(title)}
      </Text>
      <Text style={styles.line}>{withRoomForAccent(line)}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  state: {
    alignItems: 'center',
    gap: space['2'],
    paddingTop: space['8'],
    paddingBottom: space['4'],
  },
  // As high as a sign, so the words do not jump when one takes its place.
  spinner: {
    height: SIGN_SIZE,
    justifyContent: 'center',
  },
  title: {
    ...typeScale.h2,
    color: color.foreground,
    textAlign: 'center',
  },
  line: {
    ...typeScale.body,
    color: color.foreground,
    textAlign: 'center',
  },
});
