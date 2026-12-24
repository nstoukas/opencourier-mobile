import React, { useEffect, useState } from 'react';
import {
  Keyboard,
  Linking,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useReportFullScreenCard } from '@app/services/fullScreenCards';
import { setDoneNotice } from '@app/services/doneNotice';
import { useReportSetAsideJob } from '@app/services/setAsideJobs';
import { useQueryClient } from '@tanstack/react-query';
import { Button, ButtonType } from '@app/components/Button/Button';
import { useCancelledJobs } from '@app/hooks/useCancelledJobs';
import {
  acknowledgeJob,
  cancelledByText,
  cancelledPayText,
  cancelledTitle,
  FoodOutcome,
  jobNeedingAttention,
  loadAcknowledged,
  sendFoodOutcome,
} from '@app/services/cancelledJobs/cancelledJobs';
import { RoutePoint } from '@app/types/route';
import { telUrl } from '@app/utilities/jobContact';
import { QueryKeys } from '@app/utilities/queryKeys';
import { orderCodeOf } from '@app/utilities/jobCard';
import { spokenField } from '@app/utilities/spokenField';
import { NavigationArrowIcon } from 'phosphor-react-native/src/icons/NavigationArrow';
import { PhoneIcon } from 'phosphor-react-native/src/icons/Phone';
import { WarningIcon } from 'phosphor-react-native/src/icons/Warning';
import { EndedJobSheet } from '@app/components/EndedJobSheet/EndedJobSheet';
import { useNavigateTo } from '@app/hooks/useNavigateTo';
import { useKeyboardShown } from '@app/hooks/useKeyboardShown';
import { StatusBox } from '@app/components/StatusBox/StatusBox';
import {
  borderWidth,
  color,
  radius,
  space,
  typeScale,
} from '@app/styles/theme';

// The longest note the server takes (spec 0015, AC-8).
const NOTE_MAX = 500;

type Props = {
  // Whether Home is the screen in front (its useIsFocused): the list polls only then.
  inFront?: boolean;
  // Spec 0070 (AC-8): told whether this card covers the screen now, so Home shows one full screen card at a time (a
  // cancelled job first, then a taken away one). null until the phone's record of closed cards is read: not known yet.
  onShowingChange?: (showing: boolean | null) => void;
};

// Specs 0015 (AC-7, AC-8) and 0087. A sheet over the map while a cancelled job still needs the rider:
// the pay, who cancelled, and what to do with the food. After a pickup it stays until the rider
// says what happened to the food; before a pickup, until they tap OK. Nothing about the customer.
export const CancelledJobCard = ({
  inFront = true,
  onShowingChange,
}: Props) => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { data: jobs } = useCancelledJobs(inFront);
  // null until read from the phone: nothing is shown before, so a job already acknowledged never
  // flashes on a restart (row 32 review).
  const [acknowledged, setAcknowledged] = useState<Set<string> | null>(null);
  // Jobs the rider set aside with Later in this session (row 32 review, decision 32.16): the card
  // steps aside and a banner on Home brings it back. The outcome is still owed.
  const [later, setLater] = useState<Set<string>>(new Set());
  const [writingNote, setWritingNote] = useState(false);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const keyboardShown = useKeyboardShown();

  useEffect(() => {
    loadAcknowledged()
      .then(setAcknowledged)
      // Unreadable: show every job again, the safe direction.
      .catch(() => setAcknowledged(new Set()));
  }, []);

  const job = acknowledged
    ? jobNeedingAttention(jobs, acknowledged)
    : undefined;

  // A new job starts with a clean form.
  useEffect(() => {
    setWritingNote(false);
    setNote('');
    setErrorText(null);
  }, [job?.id]);

  // Spec 0070 (AC-8): covering the screen means a job needing the rider and not set aside behind its banner. Unknown
  // (null) until the closed cards are read, so the taken away card never shows in that first moment (review).
  const showing = acknowledged === null ? null : !!job && !later.has(job.id);
  useEffect(() => {
    onShowingChange?.(showing);
  }, [showing, onShowingChange]);
  // The privacy notice waits while this card covers the screen (review of spec 0078).
  useReportFullScreenCard('cancelled', showing === true);

  // Set aside with Later: Home's notices show it, and a tap there brings this card back (spec 0084).
  useReportSetAsideJob(
    job && later.has(job.id)
      ? {
          kind: 'job-cancelled',
          id: job.id,
          title: cancelledTitle(job),
          line: job.pickedUp
            ? t('translations:cancelled_reminder_food', {
                restaurant: job.pickupBusinessName || job.pickupName,
              })
            : t('translations:cancelled_reminder'),
          open: () =>
            setLater(previous => {
              const next = new Set(previous);
              next.delete(job.id);
              return next;
            }),
        }
      : null,
  );

  if (!job) {
    return null;
  }

  // The job, and the money: food brought back pays the trip, which the server saves before it answers (row 371).
  const readAgain = () =>
    Promise.all(
      [
        QueryKeys.cancelledJobs,
        QueryKeys.timeWorkedCurrent,
        QueryKeys.earningsMonth,
        QueryKeys.earningsDelivery,
      ].map(key => queryClient.invalidateQueries({ queryKey: [key] })),
    );

  const recordOutcome = async (outcome: FoodOutcome) => {
    // A failed send's message needs the keyboard's room.
    Keyboard.dismiss();
    setSending(true);
    setErrorText(null);
    try {
      await sendFoodOutcome(
        job.id,
        outcome,
        outcome === 'NOT_RETURNED' ? note.trim() : undefined,
      );
      setDoneNotice({
        kind: outcome === 'RETURNED' ? 'food-returned' : 'food-note-sent',
        deliveryId: job.id,
      });
      await readAgain();
    } catch (error: any) {
      // 409: already recorded (another phone, or a tap that reached the server twice): just refresh.
      if (error?.response?.status === 409) {
        await readAgain();
      } else {
        setErrorText(t('translations:cancelled_send_failed'));
      }
    } finally {
      setSending(false);
    }
  };

  const acknowledge = async () => {
    await acknowledgeJob(job.id).catch(() => undefined);
    setAcknowledged(previous => new Set(previous ?? []).add(job.id));
  };

  const setAside = () => setLater(previous => new Set(previous).add(job.id));

  const restaurant = job.pickupBusinessName || job.pickupName;
  const backTo = job.pickedUp ? job.pickupPoint : null;

  const sendError = errorText ? (
    <View accessibilityLiveRegion="assertive">
      <StatusBox tone="red" icon={WarningIcon} title={errorText} />
    </View>
  ) : null;

  // Set aside: a notice on Home, tap to open the card again. Offers, the job screen and the menu
  // stay usable on the ride back (values 4 and 32.8).
  if (later.has(job.id)) {
    return null;
  }

  // The question about the food takes the whole sheet (the same EndedJobSheet, so nothing closes and opens again); Back, on the phone or the button, returns to the answers.
  if (job.pickedUp && writingNote) {
    const back = () => setWritingNote(false);
    return (
      <EndedJobSheet
        title={t('translations:cancelled_food_not_returned')}
        onLater={setAside}
        onBack={back}
        busy={sending}
        testID="cancelled-job-note"
        footer={
          <>
            {sendError}
            <Button
              title={t('translations:cancelled_note_send')}
              disabled={sending || note.trim() === ''}
              isLoading={sending}
              onPress={() => recordOutcome('NOT_RETURNED')}
            />
            {/* Gives its room to the text field while the rider types. */}
            {keyboardShown ? null : (
              <Button
                type={ButtonType.white}
                title={t('translations:cancelled_back')}
                disabled={sending}
                onPress={back}
              />
            )}
          </>
        }>
        <View style={styles.question}>
          <Text style={styles.strong}>
            {t('translations:cancelled_note_placeholder')}
          </Text>
          <TextInput
            style={styles.noteInput}
            multiline
            maxLength={NOTE_MAX}
            value={note}
            onChangeText={setNote}
            // Typing again: a failed send's message gives its room back to this field.
            onFocus={() => setErrorText(null)}
            accessibilityLabel={spokenField(
              t('translations:cancelled_note_placeholder'),
              note,
            )}
          />
        </View>
      </EndedJobSheet>
    );
  }

  return (
    <EndedJobSheet
      title={cancelledTitle(job)}
      pay={cancelledPayText(job)}
      lines={[
        `${restaurant} · #${orderCodeOf(job.id)}`,
        job.leftSplit
          ? t('translations:split_left_line')
          : t('translations:cancelled_by_line', {
              by: cancelledByText(job.cancelledBy),
            }),
      ]}
      onLater={setAside}
      busy={sending}
      testID="cancelled-job-card"
      footer={
        job.pickedUp ? (
          <>
            {sendError}
            <Button
              type={ButtonType.green}
              title={t('translations:cancelled_food_returned')}
              disabled={sending}
              isLoading={sending}
              onPress={() => recordOutcome('RETURNED')}
            />
            <Button
              type={ButtonType.white}
              title={t('translations:cancelled_food_not_returned')}
              disabled={sending}
              onPress={() => {
                setErrorText(null);
                setWritingNote(true);
              }}
            />
          </>
        ) : (
          <Button
            title={t('translations:cancelled_ok')}
            onPress={acknowledge}
          />
        )
      }>
      {job.pickedUp ? (
        <View>
          <Text style={styles.muted}>
            {t('translations:cancelled_food_title')}
          </Text>
          <Text style={styles.strong}>
            {t('translations:cancelled_food_return', { restaurant })}
          </Text>
          <Text style={styles.line}>{job.pickupAddress}</Text>
        </View>
      ) : (
        <Text style={styles.strong}>
          {t(
            job.leftSplit
              ? 'translations:split_left_food'
              : 'translations:cancelled_food_none',
          )}
        </Text>
      )}
      <RestaurantButtons
        backTo={backTo}
        phoneNumber={job.pickupPhoneNumber}
        disabled={sending}
        // First out of the way (spec 0094, AC-5): the map is free on the way back, and the question which
        // app to use never opens over this sheet. The notice on Home brings it back.
        beforeNavigate={setAside}
      />
    </EndedJobSheet>
  );
};

type RestaurantButtonsProps = {
  // The restaurant's point when food goes back there (spec 0094); none, and there is no Navigate.
  backTo: RoutePoint | null | undefined;
  phoneNumber: string;
  // While an answer about the food is being sent.
  disabled: boolean;
  beforeNavigate: () => void;
};

// Navigate to the restaurant and call it, each only when the job has what it needs.
const RestaurantButtons = ({
  backTo,
  phoneNumber,
  disabled,
  beforeNavigate,
}: RestaurantButtonsProps) => {
  const { t } = useTranslation();
  const navigateTo = useNavigateTo();
  return (
    <>
      {backTo ? (
        <Button
          type={ButtonType.white}
          icon={NavigationArrowIcon}
          title={t('translations:navigate')}
          disabled={disabled}
          onPress={() => {
            beforeNavigate();
            navigateTo(backTo);
          }}
        />
      ) : null}
      {phoneNumber ? (
        <Button
          type={ButtonType.white}
          icon={PhoneIcon}
          title={t('translations:call_restaurant')}
          onPress={() =>
            Linking.openURL(telUrl(phoneNumber)).catch(() => undefined)
          }
        />
      ) : null}
    </>
  );
};

const styles = StyleSheet.create({
  question: {
    gap: space['2'],
  },
  muted: {
    ...typeScale.body,
    color: color['muted-foreground'],
  },
  strong: {
    ...typeScale.h4,
    color: color.foreground,
  },
  line: {
    ...typeScale.body,
    color: color.foreground,
  },
  noteInput: {
    ...typeScale.body,
    borderWidth: borderWidth.control,
    borderColor: color.input,
    borderRadius: radius.lg,
    padding: space['3'],
    minHeight: 96,
    textAlignVertical: 'top',
    color: color.foreground,
  },
});
