import React, { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ChatCenteredTextIcon } from 'phosphor-react-native/src/icons/ChatCenteredText';
import { CheckCircleIcon } from 'phosphor-react-native/src/icons/CheckCircle';
import { CloudSlashIcon } from 'phosphor-react-native/src/icons/CloudSlash';
import { CaseText } from '@app/components/CaseText/CaseText';
import { EmptyPage } from '@app/components/EmptyPage/EmptyPage';
import { FormFailure } from '@app/components/FormFailure/FormFailure';
import { FormPage } from '@app/components/FormPage/FormPage';
import { LoadingBlocks } from '@app/components/LoadingBlocks/LoadingBlocks';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { StatusBox } from '@app/components/StatusBox/StatusBox';
import { Tag } from '@app/components/Tag/Tag';
import { TextField } from '@app/components/TextField/TextField';
import {
  useComplaintsInView,
  useReplyToComplaint,
} from '@app/hooks/useComplaints';
import { useFormOutcome } from '@app/hooks/useFormOutcome';
import { usePageBottom } from '@app/hooks/usePageBottom';
import { MainScreenProp, MainScreens } from '@app/navigation/main/types';
import { showDialog } from '@app/services/dialog';
import { pageStyles } from '@app/styles/page';
import { color, radius, space, typeScale } from '@app/styles/theme';
import { Complaint } from '@app/types/types';
import {
  COMPLAINT_STATE_KEYS,
  COMPLAINT_TEXT_MAX_LENGTH,
  complaintCategoryKey,
  complaintDay,
  complaintFindingKey,
  complaintStateOf,
  complaintWhoKey,
  complaintWords,
} from '@app/utilities/complaints';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { coopClock } from '@app/utilities/timeWorked';

type Props = MainScreenProp<MainScreens.ComplaintPage>;

// On the co-op's clock (Europe/Athens), as on Earnings, never the phone's zone.
const dayAndTime = (iso: string) =>
  `${complaintDay(iso)}, ${coopClock(Date.parse(iso))}`;

const Heading = ({ text }: { text: string }) => (
  <Text style={styles.heading} accessibilityRole="header">
    {withRoomForAccent(text)}
  </Text>
);

// What the co-op decided, or that it was withdrawn (spec 0052 AC-7, spec 0075).
const Ending = ({ complaint }: { complaint: Complaint }) => {
  const { t } = useTranslation();
  const words = complaintWords(complaint);
  const when = (iso: string | null) =>
    iso ? (
      <Text style={pageStyles.small}>
        {t('translations:complaint_decided_on', { when: dayAndTime(iso) })}
      </Text>
    ) : null;

  if (complaint.status === 'WITHDRAWN') {
    return (
      <View style={styles.ending} testID="complaint-ending">
        <Tag header text={t('translations:complaint_state_withdrawn')} />
        <Text style={pageStyles.body}>
          {t(
            complaint.role === 'ABOUT_YOU'
              ? 'translations:complaint_withdrawn_about_you'
              : 'translations:complaint_withdrawn',
          )}
        </Text>
        <CaseText style={pageStyles.body} words={words.withdrawnReason} />
        {when(complaint.withdrawnAt)}
      </View>
    );
  }
  const { finding } = complaint;
  // A code the app does not know (a newer server) and a decision from before findings show the heading alone.
  const findingWords = finding
    ? t(complaintFindingKey(finding), { defaultValue: '' })
    : '';
  return (
    <View style={styles.ending} testID="complaint-ending">
      <Heading text={t('translations:complaint_outcome')} />
      {findingWords ? (
        <Tag
          tone={finding === 'NO_FAULT' ? 'green' : 'quiet'}
          text={findingWords}
        />
      ) : null}
      <CaseText style={pageStyles.body} words={words.outcome} />
      {when(complaint.decidedAt)}
    </View>
  );
};

// Everything the co-op holds on it that the rider may read. Never a name of who wrote it.
const Facts = ({ complaint }: { complaint: Complaint }) => {
  const { t } = useTranslation();
  // Spec 0078 (AC-7): once the co-op erased its words, the page says so in their place and keeps the rest.
  const words = complaintWords(complaint);
  const state = complaintStateOf(complaint);
  return (
    <>
      <View style={styles.top}>
        <Text style={styles.title} accessibilityRole="header">
          {withRoomForAccent(t(complaintWhoKey(complaint)))}
        </Text>
        <Text style={pageStyles.body}>
          {t('translations:complaint_job_line', {
            restaurant: complaint.delivery.pickupName,
            day: complaintDay(complaint.delivery.createdAt),
          })}
        </Text>
        <Text style={pageStyles.small}>
          {t('translations:complaint_filed_on', {
            when: dayAndTime(complaint.createdAt),
          })}
        </Text>
      </View>
      {state === 'reply' || state === 'open' ? (
        <Tag
          tone={state === 'reply' ? 'yellow' : 'quiet'}
          text={t(COMPLAINT_STATE_KEYS[state])}
        />
      ) : null}

      <View style={styles.part}>
        <Heading text={t('translations:complaint_what_happened')} />
        <Text style={styles.category}>
          {withRoomForAccent(
            t(complaintCategoryKey(complaint.category), {
              defaultValue: t('translations:complaint_category_OTHER'),
            }),
          )}
        </Text>
        <CaseText style={pageStyles.body} words={words.text} />
        {/* The photo stays with the co-op; the page only says it went with the complaint. */}
        {words.hasPhoto ? (
          <Text style={pageStyles.small}>
            {t('translations:complaint_photo_attached')}
          </Text>
        ) : null}
      </View>

      {words.reply ? (
        <View style={styles.part}>
          <Heading text={t('translations:complaint_your_reply')} />
          <CaseText style={pageStyles.body} words={words.reply} />
          {complaint.replyEnteredForRider ? (
            <Text style={pageStyles.small}>
              {t('translations:complaint_reply_entered_for_you')}
            </Text>
          ) : null}
        </View>
      ) : null}

      {complaint.status === 'OPEN' ? (
        <Text style={pageStyles.body}>
          {t(
            complaint.role === 'ABOUT_YOU'
              ? 'translations:complaint_open_about_you'
              : 'translations:complaint_open_yours',
          )}
        </Text>
      ) : null}
      {state === 'decided' || state === 'withdrawn' ? (
        <Ending complaint={complaint} />
      ) : null}
    </>
  );
};

// Spec 0092 (AC-15, AC-16): one complaint, with a reply field while it waits for the rider's reply.
export const ComplaintPage = ({ navigation, route }: Props) => {
  const { t } = useTranslation();
  const bottom = usePageBottom();
  const complaints = useComplaintsInView(navigation);
  const found = complaints.data?.pages
    .flatMap(page => page.data)
    .find(({ id }) => id === route.params.complaintId);
  const { failure, sent, tellFailure, tellSent, clearFailure } =
    useFormOutcome();
  const reply = useReplyToComplaint(tellSent, tellFailure);
  // A newer complaint can push this one past the pages that were read. It stays on screen with what was typed, and
  // shows the reply once that was stored.
  const lastSeen = useRef<Complaint>();
  lastSeen.current = found ?? reply.data ?? lastSeen.current;
  const complaint = lastSeen.current;
  const [text, setText] = useState('');
  const [writing, setWriting] = useState(false);

  const message = failure ? (
    <FormFailure words={failure} />
  ) : sent ? (
    <StatusBox
      tone="green"
      icon={CheckCircleIcon}
      title={sent.title}
      announce
      testID="reply-sent"
    />
  ) : null;

  // The reply is stored once, so the rider confirms before it goes (spec 0052, AC-5).
  const askToSend = (id: string) =>
    showDialog({
      title: t('translations:complaint_reply_confirm_title'),
      body: t('translations:complaint_reply_confirm_body'),
      buttons: [
        {
          text: t('translations:complaint_reply_send'),
          onPress: () => {
            clearFailure();
            reply.mutate({ id, text: text.trim() });
          },
        },
        { text: t('translations:cancel'), tone: 'cancel' },
      ],
    });

  const body = () => {
    if (!complaint) {
      if (complaints.data) {
        return (
          <EmptyPage
            icon={ChatCenteredTextIcon}
            title={t('translations:complaint_gone')}
            button={{
              title: t('translations:complaint_all'),
              onPress: () => navigation.navigate(MainScreens.Complaints),
            }}
            testID="complaint-gone"
          />
        );
      }
      return complaints.isError ? (
        <EmptyPage
          icon={CloudSlashIcon}
          title={t('translations:complaint_list_failed')}
          button={{
            title: t('translations:removal_try_again'),
            onPress: () => complaints.refetch(),
            busy: complaints.isFetching,
          }}
        />
      ) : (
        <LoadingBlocks />
      );
    }
    if (complaintStateOf(complaint) === 'reply') {
      return (
        <FormPage
          message={message}
          writingAtEnd={writing}
          button={{
            title: t('translations:complaint_reply_send'),
            onPress: () => askToSend(complaint.id),
            disabled: text.trim().length === 0,
            busy: reply.isPending,
          }}>
          <Facts complaint={complaint} />
          <TextField
            label={t('translations:complaint_your_reply')}
            hint={t('translations:complaint_needs_reply')}
            value={text}
            onChangeText={setText}
            onFocus={() => setWriting(true)}
            onBlur={() => setWriting(false)}
            multiline
            autoCapitalize="sentences"
            maxLength={COMPLAINT_TEXT_MAX_LENGTH}
            editable={!reply.isPending}
            testID={`complaint-reply-${complaint.id}`}
          />
        </FormPage>
      );
    }
    return (
      <ScrollView
        contentContainerStyle={[
          pageStyles.content,
          { paddingBottom: bottom + space['4'] },
        ]}>
        {message}
        <Facts complaint={complaint} />
      </ScrollView>
    );
  };

  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <ScreenHeader
        title={t('translations:complaint_page_title')}
        onBack={() => navigation.goBack()}
      />
      {body()}
    </ScreenSafeArea>
  );
};

const styles = StyleSheet.create({
  top: {
    gap: space['1'],
  },
  title: {
    ...typeScale.h2,
    color: color.foreground,
  },
  part: {
    gap: space['1'],
  },
  heading: {
    ...typeScale.h3,
    color: color.foreground,
  },
  category: {
    ...typeScale.h4,
    color: color.foreground,
  },
  ending: {
    gap: space['2'],
    padding: space['4'],
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.lg,
  },
});
