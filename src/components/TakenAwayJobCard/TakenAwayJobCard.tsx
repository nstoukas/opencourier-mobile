import React, { useEffect, useState } from 'react';
import { Linking, StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useReportFullScreenCard } from '@app/services/fullScreenCards';
import { useReportSetAsideJob } from '@app/services/setAsideJobs';
import { Button, ButtonType } from '@app/components/Button/Button';
import { useTakenAwayJobs } from '@app/hooks/useTakenAwayJobs';
import { useJobContact } from '@app/hooks/useJobContact';
import {
  acknowledgeTakenAway,
  loadTakenAwayAcknowledged,
  takenAwayNeedingAttention,
  takenAwayPayText,
  takenAwayTitle,
} from '@app/services/takenAwayJobs/takenAwayJobs';
import { telUrl } from '@app/utilities/jobContact';
import { orderCodeOf } from '@app/utilities/jobCard';
import { ChatCircleIcon } from 'phosphor-react-native/src/icons/ChatCircle';
import { PhoneIcon } from 'phosphor-react-native/src/icons/Phone';
import { EndedJobSheet } from '@app/components/EndedJobSheet/EndedJobSheet';
import { color, typeScale } from '@app/styles/theme';

type Props = {
  // Whether Home is the screen in front: the list polls only then.
  inFront?: boolean;
  // Opens the rider's chat with dispatch, not tagged with the order (the server refuses a tag on an order no longer held).
  onOpenChat?: () => void;
  // Spec 0070 (AC-8, review): a cancelled job's card covers the screen (or may, not known yet). This card then shows
  // nothing, but stays mounted, so its list keeps polling and alerting and a card set aside with Later stays set aside.
  covered?: boolean;
};

// The order as the rest of the app names it: its code, the last six characters of the delivery id (spec 0021), never the
// restaurant's own reference, which can be long (seen on the emulator, run7.19).
const orderOf = (job: { restaurantName: string; deliveryId: string }): string =>
  `${job.restaurantName} · #${orderCodeOf(job.deliveryId)}`;

// Spec 0070 (row 225). A job this rider held was taken away: given to another rider, or returned by a dispatch stop.
// Covers the screen like a cancelled job (Home shows it only when no cancelled job is showing, AC-8): what happened, the
// pay, and after a pickup to keep the food and call dispatch. OK closes it for good; Later, Back and Chat set it aside
// behind a banner. Nothing about the customer, the admin's note or the other rider.
export const TakenAwayJobCard = ({
  inFront = true,
  onOpenChat,
  covered = false,
}: Props) => {
  const { t } = useTranslation();
  const { data: jobs } = useTakenAwayJobs(inFront);
  const { data: contact } = useJobContact(inFront);
  // null until read from the phone, so an entry already closed never flashes on a restart.
  const [acknowledged, setAcknowledged] = useState<Set<string> | null>(null);
  const [later, setLater] = useState<Set<string>>(new Set());

  useEffect(() => {
    loadTakenAwayAcknowledged()
      .then(setAcknowledged)
      // Unreadable: show every entry again, the safe direction.
      .catch(() => setAcknowledged(new Set()));
  }, []);

  const job = acknowledged
    ? takenAwayNeedingAttention(jobs, acknowledged)
    : undefined;
  // Covering the screen: the full card, not its banner. The privacy notice waits while it does (review of spec 0078).
  useReportFullScreenCard('takenAway', !!job && !covered && !later.has(job.id));
  // Set aside with Later: Home's notices show it, and a tap there brings this card back (spec 0084).
  useReportSetAsideJob(
    job && !covered && later.has(job.id)
      ? {
          kind: 'job-taken-away',
          id: job.id,
          title: takenAwayTitle(job),
          line: orderOf(job),
          open: () =>
            setLater(previous => {
              const next = new Set(previous);
              next.delete(job.id);
              return next;
            }),
        }
      : null,
  );
  if (!job || covered) {
    return null;
  }

  const acknowledge = async () => {
    await acknowledgeTakenAway(job.id).catch(() => undefined);
    setAcknowledged(previous => new Set(previous ?? []).add(job.id));
  };
  const setAside = () => setLater(previous => new Set(previous).add(job.id));

  const dispatchPhone = contact?.dispatchPhoneNumber ?? null;

  if (later.has(job.id)) {
    return null;
  }

  return (
    <EndedJobSheet
      title={takenAwayTitle(job)}
      pay={takenAwayPayText(job)}
      lines={[orderOf(job)]}
      onLater={setAside}
      testID="taken-away-card"
      footer={
        <Button title={t('translations:cancelled_ok')} onPress={acknowledge} />
      }>
      {job.pickedUp ? (
        <Text style={styles.strong}>
          {t('translations:taken_away_keep_food')}
        </Text>
      ) : null}
      {job.pickedUp && dispatchPhone ? (
        <Button
          type={ButtonType.white}
          icon={PhoneIcon}
          title={t('translations:call_dispatch')}
          onPress={() =>
            Linking.openURL(telUrl(dispatchPhone)).catch(() => undefined)
          }
        />
      ) : null}
      {job.pickedUp && onOpenChat ? (
        <Button
          type={ButtonType.white}
          icon={ChatCircleIcon}
          title={t('translations:chat')}
          onPress={() => {
            setAside();
            onOpenChat();
          }}
        />
      ) : null}
    </EndedJobSheet>
  );
};

const styles = StyleSheet.create({
  strong: {
    ...typeScale.h4,
    color: color.foreground,
  },
});
