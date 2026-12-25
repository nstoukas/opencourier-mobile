import React, { useRef, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useIsFocused } from '@react-navigation/native';
import { CalendarBlankIcon } from 'phosphor-react-native/src/icons/CalendarBlank';
import { CloudSlashIcon } from 'phosphor-react-native/src/icons/CloudSlash';
import { XCircleIcon } from 'phosphor-react-native/src/icons/XCircle';
import { DayShift } from '@app/components/DayShift/DayShift';
import { EmptyPage } from '@app/components/EmptyPage/EmptyPage';
import { LoadingBlocks } from '@app/components/LoadingBlocks/LoadingBlocks';
import { MyShift, shiftName } from '@app/components/MyShift/MyShift';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { ShiftDays } from '@app/components/ShiftDays/ShiftDays';
import { StatusBox } from '@app/components/StatusBox/StatusBox';
import { gotNoAnswer, serverMessage } from '@app/hooks/useMoveDropoffPin';
import { usePageBottom } from '@app/hooks/usePageBottom';
import { useShifts } from '@app/hooks/useShifts';
import { hasServerText, renderServerText } from '@app/localization/serverText';
import { MainScreenProp, MainScreens } from '@app/navigation/main/types';
import { showDialog } from '@app/services/dialog';
import {
  BookingAction,
  MyShiftBooking,
  ShiftOccurrence,
  ShiftOfflineRecord,
  ShiftSchedule,
  actOnBooking,
  bookShift,
} from '@app/services/shifts/shiftsApi';
import { pageStyles } from '@app/styles/page';
import { color, space, typeScale } from '@app/styles/theme';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { QueryKeys } from '@app/utilities/queryKeys';
import {
  firstDay,
  givesPlaceBack,
  shiftsOfDay,
  stripDays,
} from '@app/utilities/shiftStrip';

type Props = MainScreenProp<MainScreens.Shifts>;

// What a button press asks the server for.
type ShiftRequest =
  | { kind: 'book'; occurrence: ShiftOccurrence }
  | { kind: BookingAction; bookingId: string };

const Heading = ({ text }: { text: string }) => (
  <Text style={styles.heading} accessibilityRole="header">
    {withRoomForAccent(text)}
  </Text>
);

// Row 387: the server's words in the rider's language by code, else its English (an older server sends no code).
const noticeWords = (
  english: string,
  code?: string,
  params?: Record<string, unknown>,
) =>
  code && hasServerText(`server.notice.${code}`)
    ? renderServerText(`server.notice.${code}`, params)
    : english;

// What the record says happened. A cause this app has no words for yet (a newer server) keeps the server's English.
const offlineWords = ({
  sentence,
  messageCode,
  messageParams,
}: ShiftOfflineRecord) => {
  const cause = messageParams?.cause;
  return cause && !hasServerText(`server.enum.riderOfflineCause.${cause}`)
    ? sentence
    : noticeWords(sentence, messageCode, messageParams);
};

// The day the rider looks at. Settled when the schedule is first there, and once more when it has been read anew,
// because a saved one can be a day old. Not later: booking the only free shift of a day must not carry the rider to
// another one. It is settled again when the day has left the strip.
const useChosenDay = (
  schedule: ShiftSchedule | undefined,
  isFresh: boolean,
) => {
  const [chosen, setChosen] = useState<string | null>(null);
  const first = useRef<string | null>(null);
  const settledFresh = useRef(false);
  // The last tapped day that has left the strip, as today does at midnight.
  const gone = useRef<string | null>(null);
  const days = schedule ? stripDays(schedule, Date.now()) : [];
  // The day the rider tapped, while it is still on the strip. It stands: the app settles nothing meanwhile.
  const tapped = chosen && days.includes(chosen) ? chosen : null;
  // Refs written while drawing are safe here: the same schedule and time always write the same values.
  if (schedule && chosen && !tapped) {
    gone.current = chosen;
  }
  if (
    schedule &&
    !tapped &&
    (!first.current ||
      !days.includes(first.current) ||
      (isFresh && !settledFresh.current))
  ) {
    first.current = firstDay(days, schedule, Date.now());
    settledFresh.current = isFresh;
  }
  return {
    days,
    day: tapped ?? first.current,
    // Changes whenever the app, not the rider, moves the page to another day.
    stripKey: `${first.current} ${gone.current}`,
    setChosen,
  };
};

// Spec 0027 (AC-10), in the new design since spec 0092: the rider's shifts and the next 14 days, one day at a
// time. Every time on it is the server's Athens text. It shows places per shift, never who booked or how many
// shifts anyone has (value 5). Every refusal shows the server's own sentence.
export const ShiftsScreen = ({ navigation }: Props) => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  // It polls only while in front (row 78 review).
  const isFocused = useIsFocused();
  const { data, isError, isFetchedAfterMount, shiftsOff, refetch } =
    useShifts(isFocused);
  const { days, day, stripKey, setChosen } = useChosenDay(
    data,
    isFetchedAfterMount && !isError,
  );
  const [refusal, setRefusal] = useState<string | null>(null);
  const [pulling, setPulling] = useState(false);
  const bottom = usePageBottom();
  // Two taps can come before the screen is drawn again: a ref changes at once.
  const sending = useRef(false);

  const mutation = useMutation({
    mutationFn: (request: ShiftRequest) =>
      request.kind === 'book'
        ? bookShift(request.occurrence.shiftSlotId, request.occurrence.date)
        : actOnBooking(request.bookingId, request.kind),
    onError: error =>
      setRefusal(serverMessage(error) ?? t('translations:shift_action_failed')),
    // Read again either way: a refusal often means the schedule changed (a place filled, a swap taken).
    // Returned, so the buttons stay off until the new schedule is there. Without an answer (no signal) that read
    // would fail too, after many seconds: the rider may press again at once.
    onSettled: (_data, error) => {
      const read = queryClient.invalidateQueries({
        queryKey: [QueryKeys.shifts],
      });
      if (error && gotNoAnswer(error)) {
        sending.current = false;
        return undefined;
      }
      return read.finally(() => {
        sending.current = false;
      });
    },
  });
  const { isPending } = mutation;
  const asked = isPending ? mutation.variables : undefined;

  const run = (request: ShiftRequest) => {
    if (!sending.current) {
      sending.current = true;
      setRefusal(null);
      // Stay on this day, whatever the new schedule says.
      setChosen(day);
      mutation.mutate(request);
    }
  };

  // Dropping is the one change a rider might regret, so it asks first.
  const askOf = (booking: MyShiftBooking) => (action: BookingAction) => {
    if (action !== 'drop') {
      run({ kind: action, bookingId: booking.id });
      return;
    }
    showDialog({
      title: t('translations:shift_drop_confirm_title'),
      body: givesPlaceBack(booking, data?.occurrences ?? [])
        ? t('translations:shift_drop_confirm_body', {
            shift: shiftName(booking),
          })
        : shiftName(booking),
      buttons: [
        {
          text: t('translations:shift_drop'),
          tone: 'destructive',
          onPress: () => run({ kind: 'drop', bookingId: booking.id }),
        },
        { text: t('translations:cancel'), tone: 'cancel' },
      ],
    });
  };

  const onPull = () => {
    // A pull is a new try: the page then says how that one went.
    setRefusal(null);
    setPulling(true);
    refetch().finally(() => setPulling(false));
  };

  const mine = ({ myBookings, clockOffsetMs }: ShiftSchedule) => (
    <>
      <Heading text={t('translations:shift_mine')} />
      {myBookings.length === 0 ? (
        <Text style={pageStyles.note}>
          {t('translations:shift_none_booked')}
        </Text>
      ) : (
        myBookings.map(booking => (
          <MyShift
            key={booking.id}
            booking={booking}
            now={Date.now() + clockOffsetMs}
            busy={isPending}
            asked={
              asked && asked.kind !== 'book' && asked.bookingId === booking.id
                ? asked.kind
                : null
            }
            onAsk={askOf(booking)}
          />
        ))
      )}
    </>
  );

  // Spec 0049 (AC-5): going Offline during a booked shift, as the server recorded it, in the rider's language
  // (row 387). Shown only when there is one; it changes nothing about offers or pay.
  const records = ({ offlineRecords = [] }: ShiftSchedule) =>
    offlineRecords.length > 0 ? (
      <>
        <Heading text={t('translations:shift_offline_records')} />
        {offlineRecords.map(record => (
          <View key={record.id} testID={`shift-offline-${record.id}`}>
            <Text style={pageStyles.body}>{offlineWords(record)}</Text>
            <Text style={pageStyles.small}>
              {noticeWords(record.noEffect, record.noEffectCode)}
            </Text>
          </View>
        ))}
      </>
    ) : null;

  const calendar = (schedule: ShiftSchedule) => {
    const onDay = (date: string) => shiftsOfDay(schedule, date, Date.now());
    if (!day || days.every(date => onDay(date).length === 0)) {
      return (
        <Text style={pageStyles.note}>
          {t('translations:shift_none_scheduled')}
        </Text>
      );
    }
    return (
      <>
        <ShiftDays
          // A new key draws the strip anew. It brings its chosen day into view only when first drawn, so when the app
          // moves to another day it must start again. A tap leaves the key as it is, so the strip stays put.
          key={stripKey}
          days={days}
          countOf={date => onDay(date).length}
          chosen={day}
          onChoose={setChosen}
        />
        {onDay(day).length === 0 ? (
          <Text style={pageStyles.note}>
            {t('translations:shift_none_that_day')}
          </Text>
        ) : null}
        {onDay(day).map(occurrence => (
          <DayShift
            key={`${occurrence.shiftSlotId}:${occurrence.date}`}
            occurrence={occurrence}
            busy={isPending}
            asked={
              asked?.kind === 'book'
                ? asked.occurrence.shiftSlotId === occurrence.shiftSlotId &&
                  asked.occurrence.date === occurrence.date
                : !!asked && asked.bookingId === occurrence.openSwap?.bookingId
            }
            onBook={() => run({ kind: 'book', occurrence })}
            onTake={bookingId => run({ kind: 'take', bookingId })}
          />
        ))}
      </>
    );
  };

  const body = () => {
    // The co-op's switch, which can change while the rider looks. Nothing is read meanwhile.
    if (shiftsOff) {
      return (
        <EmptyPage
          icon={CalendarBlankIcon}
          title={t('translations:shift_switched_off')}
          testID="shifts-off"
        />
      );
    }
    if (data) {
      return (
        <>
          {/* A failed press already says it above. */}
          {isError && !refusal ? (
            <StatusBox
              tone="yellow"
              icon={CloudSlashIcon}
              title={t('translations:shift_read_failed')}
              line={t('translations:shift_read_failed_line')}
              testID="shifts-old"
            />
          ) : null}
          {mine(data)}
          {records(data)}
          <Heading text={t('translations:shift_schedule')} />
          {calendar(data)}
        </>
      );
    }
    if (isError) {
      return (
        <EmptyPage
          icon={CloudSlashIcon}
          title={t('translations:shift_read_failed')}
          line={t('translations:shift_read_failed_line')}
          button={{
            title: t('translations:removal_try_again'),
            onPress: () => refetch(),
          }}
          testID="shifts-failed"
        />
      );
    }
    return <LoadingBlocks />;
  };

  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <ScreenHeader
        title={t('translations:shifts')}
        onBack={() => navigation.goBack()}
      />
      {/* Outside the scroll, so it is seen wherever the pressed button stood. */}
      {refusal ? (
        <View style={styles.refusal}>
          <StatusBox
            tone="red"
            redWords
            icon={XCircleIcon}
            title={refusal}
            announce
            testID="shift-message"
          />
        </View>
      ) : null}
      <ScrollView
        contentContainerStyle={[
          pageStyles.content,
          { paddingBottom: bottom + space['4'] },
        ]}
        refreshControl={
          <RefreshControl refreshing={pulling} onRefresh={onPull} />
        }
        testID="shifts-screen">
        {body()}
      </ScrollView>
    </ScreenSafeArea>
  );
};

const styles = StyleSheet.create({
  heading: {
    ...typeScale.h3,
    color: color.foreground,
  },
  refusal: {
    paddingHorizontal: space['4'],
    paddingTop: space['4'],
  },
});
