import React, { useEffect, useRef, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { CrosshairIcon } from 'phosphor-react-native/src/icons/Crosshair';
import { PhoneCallIcon } from 'phosphor-react-native/src/icons/PhoneCall';
import { PhoneXIcon } from 'phosphor-react-native/src/icons/PhoneX';
import { Button, ButtonType } from '@app/components/Button/Button';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { SosStateView } from '@app/components/SosStateView/SosStateView';
import { StatusBox } from '@app/components/StatusBox/StatusBox';
import useUser from '@app/hooks/useUser';
import { useLocationPermission } from '@app/hooks/useLocationPermission';
import { usePageBottom } from '@app/hooks/usePageBottom';
import { useSosRecord, useSosSendOutcome } from '@app/hooks/useSos';
import { showDialog } from '@app/services/dialog';
import { useLatestFix } from '@app/services/latestFix';
import { useLocationOff } from '@app/services/locationOff';
import {
  setSosClosedByCoop,
  useSosClosedByCoop,
} from '@app/services/sosClosed';
import { dialEmergency, useDialerFailed } from '@app/services/sosDialer';
import { SosEnd, endSos, isSharing } from '@app/services/sosStore';
import { pageStyles } from '@app/styles/page';
import { color, space } from '@app/styles/theme';
import { openLocationSettings } from '@app/utilities/locationSettings';
import { sosStateOf } from '@app/utilities/sosState';

const CONFIRM_TITLE = {
  safe: 'translations:sos_confirm_safe_title',
  falseAlarm: 'translations:sos_confirm_false_alarm_title',
} as const;

// AC-2: without the exact position the co-op cannot see where the rider is. `saysWhy` is off when the state
// above already says it.
const TurnOnLocation = ({ saysWhy }: { saysWhy: boolean }) => {
  const { t } = useTranslation();
  const { requestLocationPermission } = useLocationPermission();
  const locationOff = useLocationOff();
  return (
    <>
      {saysWhy ? (
        <Text style={[pageStyles.body, styles.centred]}>
          {t('translations:sos_no_location')}
        </Text>
      ) : null}
      <Button
        type={ButtonType.white}
        icon={CrosshairIcon}
        title={t('translations:sos_turn_on_location')}
        onPress={() =>
          locationOff
            ? openLocationSettings()
            : requestLocationPermission({ openSettingsIfBlocked: true })
        }
      />
    </>
  );
};

// A position is read every few seconds during an SOS. Older than this, none is reaching the co-op now.
export const FRESH_FIX_MS = 60_000;

const useHasFreshFix = (): boolean => {
  const fix = useLatestFix();
  // Drawn again now and then: when positions stop coming, nothing else redraws the screen.
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);
  // A fix newer than the last tick counts too.
  return fix !== null && now - fix.at < FRESH_FIX_MS;
};

// Gathers what the phone knows and asks `sosStateOf` which state that is (AC-1). `ReturnType<typeof
// useSosRecord>` is whatever type that hook returns.
const useSosState = (
  record: ReturnType<typeof useSosRecord>,
  closedByCoop: boolean,
) => {
  const outcome = useSosSendOutcome();
  const { locationPermission } = useLocationPermission();
  const locationOff = useLocationOff();
  const hasFix = useHasFreshFix();
  const hasLocation = locationPermission && !locationOff;
  const pointsWaiting = (record?.points.length ?? 0) > 0;
  const state = sosStateOf({
    closedByCoop,
    alerted: !!record?.incidentId,
    noSignal: outcome === 'noSignal',
    mustRetry: outcome === 'retry',
    pointsWaiting,
    hasLocation,
    hasFix,
  });
  return { state, pointsWaiting, hasLocation };
};

// Specs 0022 (AC-3, AC-6) and 0093: the rider's SOS. Opened by the 3 s hold, after a restart while the
// SOS is active, or from Home's "SOS active" notice. One line says what is happening, and 112 is always the
// first button. Back only leaves the screen: the SOS stays active and Home shows the notice.
export const SosScreen = () => {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const bottom = usePageBottom();
  // With large letters three buttons would leave no room for the words: only 112 stays at the bottom.
  const largeLetters = useWindowDimensions().fontScale > 1.3;
  const { user } = useUser();
  const courierId = user?.id;
  const record = useSosRecord(courierId);
  const dialerFailed = useDialerFailed();
  const sharing = isSharing(record);

  // The co-op closed it (AC-6): said here until the rider leaves, and not again after that.
  const closed = useSosClosedByCoop() && !sharing;
  const saidClosed = useRef(false);
  if (closed) {
    saidClosed.current = true;
  }
  useEffect(() => {
    // Left before it was said here: the mark stays, and the dialog says it.
    return () => {
      if (saidClosed.current) {
        setSosClosedByCoop(false);
      }
    };
  }, []);

  const { state, pointsWaiting, hasLocation } = useSosState(record, closed);

  const leave = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    }
  };
  // Closes once the rider ended it. Only after it was seen shared, because at launch the phone's storage
  // may still be being read.
  const seenSharing = useRef(false);
  useEffect(() => {
    if (sharing) {
      seenSharing.current = true;
    } else if (seenSharing.current && !closed && navigation.canGoBack()) {
      navigation.goBack();
    }
  }, [sharing, closed, navigation]);

  // "I'm safe" and "False alarm" ask once (AC-4), then stop the sharing at once on the phone; the sender
  // tells the server after the start.
  const confirmEnd = (kind: SosEnd['kind']) => {
    if (!courierId) {
      return;
    }
    showDialog({
      title: t(CONFIRM_TITLE[kind]),
      body: t('translations:sos_confirm_body'),
      buttons: [
        {
          text: t('translations:sos_confirm_yes'),
          onPress: () => {
            endSos(courierId, { kind, tappedAt: Date.now() }).catch(error =>
              console.log('Could not end the SOS', error),
            );
          },
        },
        { text: t('translations:cancel'), tone: 'cancel' },
      ],
    });
  };

  const endButtons = closed ? (
    <Button title={t('translations:session_notice_ok')} onPress={leave} />
  ) : (
    <>
      <Button
        type={ButtonType.white}
        title={t('translations:sos_im_safe')}
        onPress={() => confirmEnd('safe')}
        disabled={!sharing}
      />
      <Button
        type={ButtonType.white}
        title={t('translations:sos_false_alarm')}
        onPress={() => confirmEnd('falseAlarm')}
        disabled={!sharing}
      />
    </>
  );

  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <ScreenHeader title={t('translations:sos_title')} onBack={leave} />
      <ScrollView contentContainerStyle={pageStyles.content}>
        {dialerFailed ? (
          <StatusBox
            tone="red"
            redWords
            icon={PhoneXIcon}
            title={t('translations:sos_dialer_failed_title')}
            line={t('translations:sos_dialer_failed_line')}
            announce
            testID="sos-dialer-failed"
          />
        ) : null}
        <SosStateView state={state} pointsWaiting={pointsWaiting} />
        {state === 'noSignal' ? (
          <StatusBox
            tone="yellow"
            icon={PhoneCallIcon}
            title={t('translations:sos_112_no_internet')}
          />
        ) : null}
        {!hasLocation && !closed ? (
          <TurnOnLocation saysWhy={state !== 'alertedNoLocation'} />
        ) : null}
        {largeLetters ? endButtons : null}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: bottom + space['3'] }]}>
        <Button
          type={ButtonType.red}
          icon={PhoneCallIcon}
          title={t('translations:sos_call_112')}
          accessibilityLabel={`${t('translations:sos_call_112')}. ${t(
            'translations:sos_call_112_hint',
          )}`}
          onPress={dialEmergency}
        />
        {largeLetters ? null : endButtons}
      </View>
    </ScreenSafeArea>
  );
};

const styles = StyleSheet.create({
  centred: {
    textAlign: 'center',
  },
  footer: {
    gap: space['2'],
    paddingTop: space['3'],
    paddingHorizontal: space['4'],
    borderTopWidth: 1,
    borderTopColor: color.border,
  },
});
