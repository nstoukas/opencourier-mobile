import React, { useState } from 'react';
import {
  View,
  Image,
  Text,
  FlatList,
  TouchableOpacity,
  Alert,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Linking,
} from 'react-native';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import axios from 'axios';
import { Images } from '@app/utilities/images';
import { styles } from './ReportIssue.styles';
import { MainScreenProp, MainScreens } from '@app/navigation/main/types';
import LinearGradient from 'react-native-linear-gradient';
import { BackNavButton } from '@app/components/BackNavButton/BackNavButton';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '@app/styles/colors';
import { Button, ButtonType } from '@app/components/Button/Button';
import { touchRow } from '@app/utilities/touch';
import { Icon } from '@app/components/Icon/Icon';
import { RadioButtonIcon } from 'phosphor-react-native/src/icons/RadioButton';
import { CircleIcon } from 'phosphor-react-native/src/icons/Circle';
import { FlagIcon } from 'phosphor-react-native/src/icons/Flag';
import { PhoneOutgoingIcon } from 'phosphor-react-native/src/icons/PhoneOutgoing';
import { services } from '@app/services/service';
import { DeliveryIssueReason } from '@app/types/enums';
import { useJobContact } from '@app/hooks/useJobContact';
import { telUrl } from '@app/utilities/jobContact';

type Props = MainScreenProp<MainScreens.ReportIssue>;

// The backend stores a note of 500 characters at most (decision 66.11).
const NOTE_MAX_LENGTH = 500;

export const ReportIssue = ({ navigation, route }: Props) => {
  const { t } = useTranslation();
  const { top, bottom } = useSafeAreaInsets();
  const { order } = route.params;
  const [reportSent, setReportSent] = useState<boolean>(false);
  // True while a report is on its way, so a second tap cannot send it twice.
  const [sending, setSending] = useState<boolean>(false);
  // The reason the rider picked; nothing is sent until they press Send report
  // (row 228), so a mis-tap on a moped only changes the pick. Null: none yet.
  const [chosen, setChosen] = useState<DeliveryIssueReason | null>(null);
  // Other needs a note before it can go (decision 66.16).
  const writingNote = chosen === DeliveryIssueReason.Other;
  const [note, setNote] = useState<string>('');
  // The co-op's dispatch line (row 72), the same saved answer Home reads. false: no ten minute
  // timer, since this screen is open only briefly. Null or missing: no call button.
  const { data: contact } = useJobContact(false);
  const dispatchPhone = contact?.dispatchPhoneNumber ?? null;

  const items = [
    {
      reason: DeliveryIssueReason.WrongAddress,
      label: t('translations:wrong_address'),
    },
    {
      reason: DeliveryIssueReason.NoSignal,
      label: t('translations:no_signal'),
    },
    {
      reason: DeliveryIssueReason.OrderHanded,
      label: t('translations:order_handed'),
    },
    // Spec 0033 (decision 23.16): only once the restaurant has marked the food ready.
    ...(order.foodReadyAt
      ? [
          {
            reason: DeliveryIssueReason.FoodNotReady,
            label: t('translations:food_not_ready'),
          },
        ]
      : []),
    {
      reason: DeliveryIssueReason.Other,
      label: t('translations:other'),
    },
  ];

  // Sends the report to the server, where the admin reads it (decision 66.11),
  // and thanks the rider only once it has arrived.
  const sendReport = async (reason: DeliveryIssueReason, withNote?: string) => {
    if (sending) {
      return;
    }
    setSending(true);
    try {
      await services.orderService.reportIssue({
        id: order.id,
        reason,
        note: withNote,
      });
      setReportSent(true);
    } catch (error) {
      // The message only: the whole error would print the rider's token in the log.
      console.log('Could not send the report', (error as Error)?.message);
      // With a response, the server got the report and refused it (404 when the
      // delivery is no longer this rider's), so retrying cannot help; without one,
      // it never arrived, which is usually the signal.
      const refused = axios.isAxiosError(error) && !!error.response;
      Alert.alert(
        t('translations:report_failed_title'),
        t(
          refused
            ? 'translations:report_refused_body'
            : 'translations:report_failed_body',
        ),
      );
    } finally {
      setSending(false);
    }
  };

  const renderItem = ({ item }: { item: (typeof items)[number] }) => {
    // While a note is written, the other rows wait, so a mis-tap cannot send a
    // bare reason and throw the note away (decision 66.17).
    const waitsForNote =
      item.reason !== DeliveryIssueReason.Other && note.trim() !== '';
    const selected = item.reason === chosen;
    // A tap only picks the reason (row 228); Send report below sends it.
    return (
      <TouchableOpacity
        style={[touchRow, waitsForNote && styles.rowWaiting]}
        disabled={sending || waitsForNote}
        accessibilityRole="radio"
        accessibilityState={{
          checked: selected,
          disabled: sending || waitsForNote,
        }}
        onPress={() => setChosen(item.reason)}>
        <View style={styles.cellHorizonal}>
          <Text style={styles.cellText}>{item.label}</Text>
          {/* The same filled dot as the app's other one-of-a-list choices (SettingsCell). */}
          <Icon
            icon={selected ? RadioButtonIcon : CircleIcon}
            weight={selected ? 'fill' : 'bold'}
            size={20}
            tone={selected ? 'success' : 'foreground'}
          />
        </View>
        <View style={styles.separator} />
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <LinearGradient
        style={[styles.gradient, { height: top + 100 }]}
        colors={Colors.onlineGradientArray}
      />
      <ScreenSafeArea style={styles.safe}>
        {!reportSent && (
          <>
            <View style={styles.navHeader}>
              <Text
                style={styles.title}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}>
                {t('translations:report_issue')}
              </Text>
              <BackNavButton onPress={() => navigation.goBack()} />
            </View>

            {/* Lifts the note box above the keyboard on both systems. Android used to
                resize the window itself (adjustResize), but the app draws edge to edge
                since SDK 35 and it no longer does, so Android needs the padding too
                (row 114). It pads only by the real overlap, so nothing doubles up. */}
            <KeyboardAvoidingView
              style={styles.keyboardArea}
              behavior="padding">
              <FlatList
                keyExtractor={item => item.reason}
                data={items}
                // The rows are one choice out of the list, so screen readers say "1 of 5".
                accessibilityRole="radiogroup"
                // With the note's keyboard up, a tap on another row picks it at once
                // instead of only closing the keyboard (React Native's default).
                keyboardShouldPersistTaps="handled"
                // extraData is FlatList's documented way to redraw its rows when
                // something outside data changes: here, the picked reason's dot.
                extraData={chosen}
                renderItem={renderItem}
              />

              {/* Send report shows once a reason is picked: that press is the
                  one confirm before anything leaves the phone (row 228). */}
              {chosen !== null && (
                // ScreenSafeArea pads the bottom only on iOS, so Android adds
                // the inset itself to keep Send report clear of the gesture bar.
                <View
                  style={[
                    styles.noteBox,
                    { paddingBottom: Platform.OS === 'android' ? bottom : 0 },
                  ]}>
                  {/* A bare "Other" tells the admin nothing, so Send waits for a note. */}
                  {writingNote && (
                    <>
                      <TextInput
                        style={styles.noteInput}
                        value={note}
                        onChangeText={setNote}
                        placeholder={t('translations:report_note_placeholder')}
                        multiline
                        autoFocus
                        maxLength={NOTE_MAX_LENGTH}
                      />
                      <Text style={styles.noteCount}>
                        {`${note.length}/${NOTE_MAX_LENGTH}`}
                      </Text>
                    </>
                  )}
                  <Button
                    type={ButtonType.redBGRedText}
                    title={t('translations:report_send')}
                    disabled={sending || (writingNote && !note.trim())}
                    isLoading={sending}
                    onPress={() =>
                      writingNote
                        ? sendReport(DeliveryIssueReason.Other, note.trim())
                        : sendReport(chosen)
                    }
                  />
                </View>
              )}
            </KeyboardAvoidingView>
          </>
        )}

        {reportSent && (
          <View style={styles.contentReported}>
            <Image source={Images.Cone} />
            <Text style={styles.textThanks}>
              {t('translations:report_issue_sent_title')}
            </Text>
            {/* Says who reads it (row 228). */}
            <Text style={styles.textErrors}>
              {t('translations:report_issue_sent_body')}
            </Text>
            {/* For help now: the dialer opens with dispatch's number, only when the co-op set one. */}
            {dispatchPhone ? (
              <Button
                style={styles.callDispatch}
                type={ButtonType.white}
                icon={PhoneOutgoingIcon}
                iconWeight="fill"
                title={t('translations:call_dispatch')}
                onPress={() =>
                  Linking.openURL(telUrl(dispatchPhone)).catch(() => undefined)
                }
              />
            ) : null}
            <Button
              type={ButtonType.yellow}
              title={t('translations:report_sent_back')}
              onPress={() => navigation.goBack()}
              iconPosition="left"
              icon={FlagIcon}
              iconWeight="fill"
            />
          </View>
        )}
      </ScreenSafeArea>
    </View>
  );
};
