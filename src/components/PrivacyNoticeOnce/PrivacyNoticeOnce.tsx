import React, { useEffect, useState } from 'react';
import {
  AppState,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Button, ButtonType } from '@app/components/Button/Button';
import { NoticeText } from '@app/components/NoticeText/NoticeText';
import { isSharing } from '@app/services/sosStore';
import { useFullScreenCardShowing } from '@app/services/fullScreenCards';
import { useSosRecord } from '@app/hooks/useSos';
import { navigationRef } from '@app/navigation/navigationRef';
import { RootScreen } from '@app/navigation/types';
import { isAlertScreenInFront } from '@app/services/offerPush/phone';
import {
  fetchRiderNotice,
  getSeenPrivacyVersion,
  markPrivacyVersionSeen,
} from '@app/services/privacyNotice';
import { QueryKeys } from '@app/utilities/queryKeys';
import { services } from '@app/services/service';
import { color, space, typeScale } from '@app/styles/theme';

// How often it looks again for a calm moment while one is owed (the offer screen and the screen in front are not
// React state, so nothing else would tell it).
const RECHECK_MS = 15_000;

// Whether a notice would get in the rider's way now: Online (they may be riding, and the notice would cover Home's SOS
// button; operator's call, review of slice 4), a job held, an offer showing or on its way, an SOS shared, the SOS
// screen in front, or a cancelled or taken away job's full screen card. Lists not loaded yet count as busy: an offer
// may be about to show.
// `jobsLoading` is told apart: a job list kept from yesterday may say "no job" until its reload lands, so the notice
// waits for it before it opens (row 408), but a reload later does not close a notice the rider is reading.
const useRiderBusy = (
  courierId: string,
  offline: boolean,
): { busy: boolean; jobsLoading: boolean } => {
  // The orders Home already reads: `enabled: false` reads them from the cache and never asks the server itself (Home
  // does). The same queryFn as Home's, so a refresh of the key elsewhere finds one.
  const jobs = useQuery({
    queryKey: [QueryKeys.inProgressOrders],
    queryFn: services.orderService.getInProgressOrders,
    enabled: false,
  });
  const offers = useQuery({
    queryKey: [QueryKeys.newOrders],
    queryFn: services.orderService.getNewOrders,
    enabled: false,
  });
  const sosSharing = isSharing(useSosRecord(courierId));
  const cardShowing = useFullScreenCardShowing();
  const jobsLoading = jobs.isFetching;
  if (!offline || cardShowing) {
    return { busy: true, jobsLoading };
  }
  // Fetching: an offer the live connection just announced may be on its way to the screen.
  if (
    jobs.data === undefined ||
    offers.data === undefined ||
    offers.isFetching
  ) {
    return { busy: true, jobsLoading };
  }
  const sosInFront =
    navigationRef.isReady() &&
    navigationRef.getCurrentRoute()?.name === RootScreen.Sos;
  const busy =
    jobs.data.length > 0 || offers.data.length > 0 || sosSharing || sosInFront;
  return { busy, jobsLoading };
};

// Spec 0078 (AC-24): after the co-op approves the riders' notice for the first time, or approves a version with "Show
// this to everyone again", the rider sees it once on its own; one tap closes it. Never over a job, an offer or an SOS:
// it waits while the rider holds a job, has an offer, shares an SOS, or has the offer screen or the SOS screen in front.
// Never a draft. The phone remembers the version it showed; the server keeps no record of who read it.
export const PrivacyNoticeOnce = ({
  courierId,
  offline,
}: {
  courierId: string;
  offline: boolean;
}) => {
  const { t } = useTranslation();
  const notice = useQuery({
    queryKey: [QueryKeys.riderPrivacyNotice],
    queryFn: fetchRiderNotice,
  });
  const { busy, jobsLoading } = useRiderBusy(courierId, offline);
  // undefined until the phone has been read.
  const [seen, setSeen] = useState<string | null | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    getSeenPrivacyVersion().then(setSeen);
  }, []);

  // Read again when the app comes back to the front, so a newly approved notice reaches a rider who keeps the app
  // open for days, not only after a restart (review of slice 4).
  const { refetch } = notice;
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        refetch().catch(() => undefined);
      }
    });
    return () => subscription.remove();
  }, [refetch]);

  const version = notice.data?.showVersion ?? null;
  const owed =
    !!version &&
    notice.data?.isDraft === false &&
    seen !== undefined &&
    seen !== version;

  // While one is owed and not shown, look again now and then.
  // Only while nothing else holds it back: busy changes redraw on their own, the alert screen does not.
  useEffect(() => {
    if (!owed || open || busy || jobsLoading) {
      return;
    }
    const timer = setInterval(() => setTick(value => value + 1), RECHECK_MS);
    return () => clearInterval(timer);
  }, [owed, open, busy, jobsLoading]);

  useEffect(() => {
    if (!owed || open || busy || jobsLoading) {
      return;
    }
    let current = true;
    isAlertScreenInFront().then(alertInFront => {
      if (current && !alertInFront) {
        setOpen(true);
      }
    });
    return () => {
      current = false;
    };
  }, [owed, open, busy, jobsLoading, tick]);

  // An offer or an SOS arriving while it is open: it steps aside, and comes back at the next calm moment.
  useEffect(() => {
    if (open && busy) {
      setOpen(false);
    }
  }, [open, busy]);

  const close = () => {
    if (version) {
      setSeen(version);
      // A phone that can't store it shows the notice again next time, the safe side.
      markPrivacyVersionSeen(version).catch(() => undefined);
    }
    setOpen(false);
  };

  if (!open || !notice.data) {
    return null;
  }
  return (
    <Modal visible animationType="fade" onRequestClose={close}>
      <View style={styles.screen} testID="privacy-notice-once">
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title} accessibilityRole="header">
            {t('translations:privacy_notice_once_title')}
          </Text>
          <NoticeText markdown={notice.data.content} />
        </ScrollView>
        {/* Below the text, always in reach: one tap closes it. */}
        <View style={styles.footer}>
          <Button
            type={ButtonType.green}
            title={t('translations:privacy_notice_ok')}
            onPress={close}
          />
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: color.background,
  },
  content: {
    padding: space['6'],
  },
  title: {
    ...typeScale.caption,
    color: color['muted-foreground'],
    marginBottom: space['3'],
  },
  footer: {
    padding: space['4'],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.border,
  },
});
