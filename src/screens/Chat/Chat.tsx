import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  FlatList,
  KeyboardAvoidingView,
  StyleSheet,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useIsFocused } from '@react-navigation/native';
import { ChatCircleIcon } from 'phosphor-react-native/src/icons/ChatCircle';
import { CloudSlashIcon } from 'phosphor-react-native/src/icons/CloudSlash';
import { Button, ButtonType } from '@app/components/Button/Button';
import { CallDispatchIcon } from '@app/components/CallDispatch/CallDispatch';
import { ChatComposer } from '@app/components/ChatComposer/ChatComposer';
import { ChatRow } from '@app/components/ChatRow/ChatRow';
import { EmptyPage } from '@app/components/EmptyPage/EmptyPage';
import { LoadingBlocks } from '@app/components/LoadingBlocks/LoadingBlocks';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { StatusBox } from '@app/components/StatusBox/StatusBox';
import { MainScreenProp, MainScreens } from '@app/navigation/main/types';
import {
  useChatMessages,
  useChatQuickReplies,
  useChatSender,
} from '@app/hooks/useChat';
import { useConnectionStatus } from '@app/services/socket';
import { markChatSeen } from '@app/services/chat/chatSeen';
import { clearChatNotice } from '@app/services/chat/chatNotice';
import type { OutgoingChat } from '@app/services/chat/chatOutgoing';
import { dropStoredOutgoing } from '@app/services/chat/chatOutgoing';
import { pageStyles } from '@app/styles/page';
import { space } from '@app/styles/theme';
import { ChatListRow, chatRows } from '@app/utilities/chatRows';
import { orderCodeOf } from '@app/utilities/jobCard';

type Props = MainScreenProp<MainScreens.Chat>;

// The messages while the screen is open: asked again as needed, and marked seen on this phone.
const useOpenChat = () => {
  const focused = useIsFocused();
  // Focus stays true while the app is in the background or the phone is locked, so the screen also
  // follows `AppState` (the app in front or not), as useDispatchState does. No TanStack focus manager
  // is wired to AppState here (review of 2026-11-18).
  const [appActive, setAppActive] = useState(
    AppState.currentState === 'active',
  );
  const onScreen = focused && appActive;
  const connection = useConnectionStatus();
  // AC-8: with no live connection (Offline with no job, or no signal) the open screen polls, only
  // while it is really on screen.
  const messages = useChatMessages({
    poll: onScreen && connection !== 'connected',
  });
  // Back in front: fetch once, so what is marked seen below is what is really on screen now.
  const { refetch } = messages;
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      setAppActive(state === 'active');
      if (state === 'active') {
        refetch();
      }
    });
    return () => subscription.remove();
  }, [refetch]);

  // AC-12: what is on screen is seen, on this phone only. The notice in the shade goes too. Never in
  // the background: a message that arrives then has not been seen.
  useEffect(() => {
    if (onScreen && messages.data) {
      markChatSeen(messages.data).catch(() => undefined);
      clearChatNotice();
    }
  }, [onScreen, messages.data]);

  // A send whose answer was lost is in the server's list already: it is no longer outgoing.
  useEffect(() => {
    dropStoredOutgoing(messages.data);
  }, [messages.data]);

  return messages;
};

type ConversationProps = {
  rows: ChatListRow[];
  onRetry: (item: OutgoingChat) => void;
  // Nothing could be read, so the rows are only the rider's own unsent words.
  onReadAgain: (() => void) | null;
  isReading: boolean;
};

const Conversation = ({
  rows,
  onRetry,
  onReadAgain,
  isReading,
}: ConversationProps) => {
  const { t } = useTranslation();
  const listRef = useRef<FlatList<ChatListRow>>(null);
  // The height of all the rows together, and of the box they scroll in, as last laid out.
  const contentHeight = useRef(0);
  const listHeight = useRef(0);
  // Shows the newest row whole, just above the presets and the box. FlatList's own scrollToEnd guesses
  // where the last row ends from rows it has measured, so a row it has not measured yet (a new
  // message, the send just made) left it about one row short (verify run, 2026-11-18). These two
  // heights are the real ones, so the bottom is exact.
  const showNewest = () =>
    listRef.current?.scrollToOffset({
      offset: Math.max(0, contentHeight.current - listHeight.current),
      animated: false,
    });

  return (
    <FlatList
      ref={listRef}
      style={styles.fill}
      contentContainerStyle={styles.list}
      data={rows}
      keyExtractor={row => row.key}
      renderItem={({ item }) => <ChatRow row={item} onRetry={onRetry} />}
      keyboardShouldPersistTaps="handled"
      // The rows changed height: a message came, was sent or drew.
      onContentSizeChange={(_width, height) => {
        contentHeight.current = height;
        showNewest();
      }}
      // The box changed height: the ready answers appeared or the keyboard opened or closed.
      onLayout={event => {
        listHeight.current = event.nativeEvent.layout.height;
        showNewest();
      }}
      ListHeaderComponent={
        onReadAgain ? (
          <View style={styles.failed}>
            <StatusBox
              tone="yellow"
              icon={CloudSlashIcon}
              title={t('translations:chat_load_failed')}
            />
            <Button
              type={ButtonType.white}
              title={t('translations:removal_try_again')}
              onPress={onReadAgain}
              disabled={isReading}
              isLoading={isReading}
              accessibilityLabel={t('translations:removal_try_again')}
            />
          </View>
        ) : null
      }
      ListEmptyComponent={
        <EmptyPage
          icon={ChatCircleIcon}
          title={t('translations:chat_empty_title')}
          line={t('translations:chat_empty')}
          testID="chat-empty"
        />
      }
    />
  );
};

// Spec 0034 (chat), AC-12: the rider's one conversation with dispatch. Opened from a job (its messages
// are tagged with that delivery) or from More (no tag). Presets first and typing second, so
// help is one tap away (AC-13). Nothing here tells dispatch whether the rider read anything (AC-6).
export const Chat = ({ navigation, route }: Props) => {
  const { t } = useTranslation();
  // The order it was opened from, until the rider takes it off (spec 0092, AC-11).
  const openedFrom = route.params?.deliveryId ?? null;
  const [takenOff, setTakenOff] = useState<string | null>(null);
  const deliveryId = openedFrom === takenOff ? null : openedFrom;
  const orderReference =
    route.params?.orderReference ?? (deliveryId && orderCodeOf(deliveryId));
  const messages = useOpenChat();
  const quickReplies = useChatQuickReplies();
  const { outgoing, send, retry } = useChatSender();
  const rows = useMemo(
    () => chatRows(messages.data ?? [], outgoing, Date.now()),
    [messages.data, outgoing],
  );
  const failed = !messages.data && messages.isError;

  const readAgain = () => {
    messages.refetch();
  };

  const body = () => {
    // The rider's own unsent words show even when nothing could be read.
    if (messages.data || rows.length > 0) {
      return (
        <Conversation
          rows={rows}
          onRetry={retry}
          onReadAgain={failed ? readAgain : null}
          isReading={messages.isFetching}
        />
      );
    }
    if (failed) {
      return (
        <EmptyPage
          icon={CloudSlashIcon}
          title={t('translations:chat_load_failed')}
          button={{
            title: t('translations:removal_try_again'),
            onPress: readAgain,
            busy: messages.isFetching,
          }}
          testID="chat-failed"
        />
      );
    }
    return <LoadingBlocks />;
  };

  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <ScreenHeader
        title={t('translations:chat_dispatch')}
        onBack={() => navigation.goBack()}
        end={<CallDispatchIcon />}
      />
      {/* Lifts the answers and the field above the keyboard, on both systems: from Android 15 apps draw edge to
          edge and adjustResize no longer does it (row 114). It pads only by how much the keyboard overlaps it. */}
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        <View style={styles.fill}>{body()}</View>
        <ChatComposer
          answers={quickReplies.data ?? []}
          order={orderReference && deliveryId ? `#${orderReference}` : null}
          onDropOrder={() => setTakenOff(openedFrom)}
          onSend={text => send(text, deliveryId)}
        />
      </KeyboardAvoidingView>
    </ScreenSafeArea>
  );
};

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  list: {
    // Lets the empty page stand in the middle.
    flexGrow: 1,
    padding: space['4'],
    gap: space['3'],
  },
  failed: {
    gap: space['3'],
  },
});
