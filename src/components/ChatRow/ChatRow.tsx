import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ArrowClockwiseIcon } from 'phosphor-react-native/src/icons/ArrowClockwise';
import { Icon } from '@app/components/Icon/Icon';
import type { ChatMessage } from '@app/services/chat/chatService';
import type { OutgoingChat } from '@app/services/chat/chatOutgoing';
import {
  borderWidth,
  color,
  control,
  radius,
  space,
  typeScale,
} from '@app/styles/theme';
import type { ChatListRow } from '@app/utilities/chatRows';
import { dayLabel } from '@app/utilities/dateLabels';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { addDays, coopClock, coopDate } from '@app/utilities/timeWorked';

// "Today", "Yesterday" or "Tuesday 22 Dec", on the co-op's clock.
const DayLine = ({ date }: { date: string }) => {
  const { t } = useTranslation();
  const today = coopDate(Date.now());
  const words =
    date === today
      ? t('translations:today')
      : date === addDays(today, -1)
      ? t('translations:yesterday')
      : dayLabel(date);
  return (
    <Text style={[styles.meta, styles.middle]} accessibilityRole="header">
      {withRoomForAccent(words)}
    </Text>
  );
};

const Message = ({ message }: { message: ChatMessage }) => {
  const { t } = useTranslation();
  const time = coopClock(Date.parse(message.createdAt));
  if (message.senderKind === 'SYSTEM') {
    return (
      <Text style={[styles.meta, styles.middle]}>
        {`${time} · ${message.body}`}
      </Text>
    );
  }
  const mine = message.senderKind === 'COURIER';
  const meta = [
    // Row 237 (test round F12): always the app's own word. The server's senderName is the English "Dispatch" on
    // every dispatch message (never a person's name, spec 0034 AC-5).
    mine ? null : t('translations:chat_dispatch'),
    time,
    message.orderReference
      ? t('translations:chat_about_order', {
          order: `#${message.orderReference}`,
        })
      : null,
    mine && message.readByDispatch ? t('translations:chat_read') : null,
  ].filter(Boolean);
  return (
    <View
      style={mine ? styles.mine : styles.theirs}
      testID={`chat-message-${message.id}`}>
      <Text style={[styles.meta, mine && styles.metaMine]}>
        {meta.join(' · ')}
      </Text>
      <View
        style={[styles.bubble, mine ? styles.mineBubble : styles.theirsBubble]}>
        <Text style={[styles.words, mine && styles.mineWords]}>
          {withRoomForAccent(message.body)}
        </Text>
      </View>
    </View>
  );
};

// Spec 0092 (AC-9): one the co-op has not stored yet: on its way, or not sent with a way to try again.
const Outgoing = ({
  item,
  onRetry,
}: {
  item: OutgoingChat;
  onRetry: (item: OutgoingChat) => void;
}) => {
  const { t } = useTranslation();
  const failed = item.state === 'failed';
  return (
    <View style={styles.mine}>
      {failed ? null : (
        <Text style={[styles.meta, styles.metaMine]}>
          {t('translations:chat_sending')}
        </Text>
      )}
      <View
        style={[
          styles.bubble,
          styles.mineBubble,
          failed && styles.failedBubble,
        ]}>
        <Text style={[styles.words, !failed && styles.mineWords]}>
          {withRoomForAccent(item.body)}
        </Text>
      </View>
      {/* A live region: Android reads it out when it appears. */}
      {failed ? (
        <View style={styles.failure} accessibilityLiveRegion="polite">
          {/* A refusal (a 4xx) says why in the server's own words. */}
          {item.refusal ? (
            <Text style={[styles.meta, styles.metaMine]}>{item.refusal}</Text>
          ) : null}
          <Pressable
            style={styles.retry}
            onPress={() => onRetry(item)}
            accessibilityRole="button"
            testID={`chat-retry-${item.clientMessageId}`}>
            <Icon icon={ArrowClockwiseIcon} size={20} tone="destructive" />
            <Text style={styles.retryWords}>
              {withRoomForAccent(
                t(
                  item.tagDropped
                    ? 'translations:chat_retry_untagged'
                    : 'translations:chat_not_sent',
                ),
              )}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
};

type Props = {
  row: ChatListRow;
  onRetry: (item: OutgoingChat) => void;
};

export const ChatRow = ({ row, onRetry }: Props) => {
  switch (row.kind) {
    case 'day':
      return <DayLine date={row.date} />;
    case 'message':
      return <Message message={row.message} />;
    case 'outgoing':
      return <Outgoing item={row.item} onRetry={onRetry} />;
  }
};

const styles = StyleSheet.create({
  meta: {
    ...typeScale['body-sm'],
    color: color['muted-foreground'],
  },
  metaMine: {
    textAlign: 'right',
  },
  middle: {
    textAlign: 'center',
    paddingTop: space['2'],
  },
  mine: {
    alignItems: 'flex-end',
    gap: space['1'],
  },
  theirs: {
    alignItems: 'flex-start',
    gap: space['1'],
  },
  bubble: {
    maxWidth: '82%',
    borderRadius: radius.xl,
    paddingHorizontal: space['3'],
    paddingVertical: space['2'],
  },
  mineBubble: {
    backgroundColor: color.primary,
    borderBottomRightRadius: radius.sm,
  },
  theirsBubble: {
    backgroundColor: color.secondary,
    borderBottomLeftRadius: radius.sm,
  },
  failedBubble: {
    backgroundColor: color.background,
    borderWidth: borderWidth.control,
    borderColor: color.destructive,
  },
  words: {
    ...typeScale.body,
    color: color.foreground,
  },
  mineWords: {
    color: color['primary-foreground'],
  },
  failure: {
    alignItems: 'flex-end',
  },
  retry: {
    minHeight: control.xl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['2'],
  },
  retryWords: {
    ...typeScale.h4,
    color: color.destructive,
    textAlign: 'right',
    flexShrink: 1,
  },
});
