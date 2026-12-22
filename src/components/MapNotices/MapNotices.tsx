import React, { useEffect, useRef } from 'react';
import {
  AccessibilityInfo,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { Icon } from '@app/components/Icon/Icon';
import { MapNotice, NOTICE_LOOKS } from '@app/components/MapNotices/MapNotice';
import {
  HomeNotice,
  noticeLimit,
  splitNotices,
} from '@app/utilities/homeNotices';
import {
  color,
  control,
  radius,
  shadow,
  space,
  typeScale,
} from '@app/styles/theme';

type Props = {
  // Already sorted, the most urgent first (useHomeNotices).
  notices: HomeNotice[];
  // The offer in the panel, or null. An offer leaves room for one notice, and a new one closes the list.
  offerId: string | null;
  inFront: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

// Spec 0084 (AC-13): the notices under the bar. Two at most, then "+N", which opens them all.
export const MapNotices = ({
  notices,
  offerId,
  inFront,
  open,
  onOpenChange,
}: Props) => {
  const { t } = useTranslation();
  const { height, fontScale } = useWindowDimensions();
  const { shown, hidden } = splitNotices(
    notices,
    noticeLimit(offerId !== null, height, fontScale),
  );

  // An offer arriving, or leaving Home, closes the list, so it never sits over a counting offer.
  useEffect(() => {
    onOpenChange(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offerId, inFront]);
  // Nothing left to hide: the next time there is, the list starts closed.
  const nothingHidden = hidden.length === 0;
  useEffect(() => {
    if (nothingHidden) {
      onOpenChange(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nothingHidden]);

  // AC-20: a notice is read out once, when it first appears, without moving the focus.
  const readOut = useRef<string[]>([]);
  const ids = notices.map(notice => notice.id).join('|');
  useEffect(() => {
    if (!inFront) {
      return;
    }
    notices
      .filter(notice => !readOut.current.includes(notice.id))
      .forEach(notice =>
        AccessibilityInfo.announceForAccessibility(
          notice.line ? `${notice.title}. ${notice.line}` : notice.title,
        ),
      );
    readOut.current = notices.map(notice => notice.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, inFront]);

  if (open && !nothingHidden) {
    return (
      <>
        <ScrollView
          style={{ maxHeight: height / 2 }}
          contentContainerStyle={styles.list}
          testID="notices-list">
          {notices.map(notice => (
            <MapNotice key={notice.id} notice={notice} />
          ))}
        </ScrollView>
        <Pressable
          style={styles.more}
          onPress={() => onOpenChange(false)}
          accessibilityRole="button"
          // Said out loud on purpose: Android reuses the "+N" button here and kept its old label.
          accessibilityLabel={t('translations:notices_less')}
          testID="notices-less">
          <Text style={styles.moreText}>{t('translations:notices_less')}</Text>
        </Pressable>
      </>
    );
  }

  // The most urgent hidden one gives "+N" its colour and icon.
  const next = hidden[0];
  const look = next ? NOTICE_LOOKS[next.tone] : null;
  return (
    <>
      {shown.map(notice => (
        <MapNotice key={notice.id} notice={notice} />
      ))}
      {next && look ? (
        <Pressable
          style={[
            styles.more,
            { backgroundColor: look.background, borderColor: look.border },
          ]}
          onPress={() => onOpenChange(true)}
          accessibilityRole="button"
          accessibilityLabel={t('translations:notices_more', {
            count: hidden.length,
          })}
          testID="notices-more">
          <Icon icon={next.icon} size={20} tone={look.icon} />
          <Text style={[styles.moreText, { color: color[look.text] }]}>
            {`+${hidden.length}`}
          </Text>
        </Pressable>
      ) : null}
    </>
  );
};

const styles = StyleSheet.create({
  list: {
    gap: space['2'],
  },
  more: {
    minHeight: control.xl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    gap: space['2'],
    paddingHorizontal: space['4'],
    borderWidth: 1,
    borderRadius: radius.full,
    borderColor: color.input,
    backgroundColor: color.popover,
    ...shadow.md,
  },
  moreText: {
    ...typeScale['button-lg'],
    color: color.foreground,
  },
});
