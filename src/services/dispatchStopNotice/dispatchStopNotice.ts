import { Platform } from 'react-native';
import notifee, {
  AndroidImportance,
  AndroidVisibility,
} from '@notifee/react-native';
import i18next from 'i18next';
// `type` brings in only the TypeScript description, no code.
import type { QueryClient } from '@tanstack/react-query';
import { QueryKeys } from '@app/utilities/queryKeys';
import { notificationText } from '@app/utilities/notificationText';
import {
  dispatchStopSentence,
  stopReasonText,
} from '@app/utilities/dispatchStopSentence';
import { renderServerText, whenText } from '@app/localization/serverText';
import { toAppLanguage } from '@app/localization/appLanguage';
import { SMALL_ICON } from '@app/services/notifications/smallIcon';

// Row 207 (spec 0014's follow up): the server tells every Online rider when dispatch stops for heat or a storm, and
// again when it restarts, over the live connection and by push. The phone reads the stop again (so Home's banner
// changes at once) and posts a notification with the phone's sound, for a rider who is riding with the app in a
// pocket (value 3). The same notice comes twice (live and push): it is shown once.

export const DISPATCH_STOP_CHANNEL_ID = 'dispatch-stop';

const NOTIFICATION_ID_PREFIX = 'dispatch-stop-';
// One id per stop: the restart replaces the stop's notice in the shade instead of stacking under it.
const notificationId = (stopId: string): string =>
  `${NOTIFICATION_ID_PREFIX}${stopId}`;

export type DispatchStopNotice = {
  kind: 'STOPPED' | 'RESTARTED';
  stopId: string;
  // The server's English sentence ('' on a restart, which the phone words itself).
  message: string;
  messageCode: string | null;
  messageParams: Record<string, unknown>;
};

// The push sends the sentence's values as JSON text; the live connection sends an object. Anything unreadable is {}.
const paramsOf = (raw: unknown): Record<string, unknown> => {
  if (raw && typeof raw === 'object') {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === 'string' && raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      return parsed && typeof parsed === 'object'
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  return {};
};

// The live message (an object) or the push data (every value a string, '' for none): both read the same.
export const parseDispatchStopNotice = (
  raw: unknown,
): DispatchStopNotice | null => {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const data = raw as Record<string, unknown>;
  if (data.kind !== 'STOPPED' && data.kind !== 'RESTARTED') {
    return null;
  }
  if (typeof data.stopId !== 'string' || !data.stopId) {
    return null;
  }
  return {
    kind: data.kind,
    stopId: data.stopId,
    message: typeof data.message === 'string' ? data.message : '',
    messageCode:
      typeof data.messageCode === 'string' && data.messageCode
        ? data.messageCode
        : null,
    messageParams: paramsOf(data.messageParams),
  };
};

type Translate = (key: string, options?: Record<string, unknown>) => string;

// A stop's body, short (operator, 3 Dec, from the screenshots): the title already says dispatch stopped, so the
// body is only until when and why, "Until 23:00 (heat)", and it fits on one line. Built from the sentence's own values
// for the two codes the server sends a rider; anything else (an older server, a value missing) is null, and the
// notice shows the server's whole sentence instead. The Home banner keeps the whole sentence.
const shortStopBody = (
  notice: DispatchStopNotice,
  t: Translate,
): string | null => {
  const { reason, until } = notice.messageParams;
  if (typeof reason !== 'string' || !reason) {
    return null;
  }
  const reasonWord = renderServerText(
    `server.enum.dispatchStopReason.${reason}`,
  );
  if (notice.messageCode === 'DISPATCH_STOPPED_RIDER') {
    const ms = typeof until === 'string' ? Date.parse(until) : NaN;
    if (Number.isNaN(ms)) {
      return null;
    }
    return t('translations:dispatch_stopped_notice_until', {
      until: whenText(ms, toAppLanguage(i18next.language)),
      reason: reasonWord,
    });
  }
  if (notice.messageCode === 'DISPATCH_STOPPED_RIDER_OPEN') {
    return t('translations:dispatch_stopped_notice_open', {
      reason: reasonWord,
    });
  }
  return null;
};

// The notice's words in the rider's language. A stop: its title and, short, until when and why. A restart: the
// title alone (the operator wants the app's text short, decision of 23 Nov).
export const dispatchStopNoticeText = (
  notice: DispatchStopNotice,
  t: Translate,
): { title: string; body?: string } => {
  if (notice.kind === 'RESTARTED') {
    return { title: t('translations:dispatch_restarted_title') };
  }
  // Row 263: the admin's written reason after the short body, "Until 23:00 (other reasons): Road closed at the
  // port". The whole sentence (the fallback) already ends with it.
  const short = shortStopBody(notice, t);
  const reasonText = stopReasonText(notice.messageParams);
  const body =
    short && reasonText
      ? `${short.replace(/\.\s*$/, '')}: ${reasonText}`
      : short ?? dispatchStopSentence(notice);
  return {
    title: t('translations:dispatch_stopped_title'),
    body: body || undefined,
  };
};

const ensureChannel = async () => {
  if (Platform.OS !== 'android') {
    return;
  }
  // HIGH with the phone's sound: a stop is a safety notice for someone on a moped. Android fixes a channel's
  // importance and sound when it is first made, so a change needs a new channel id.
  await notifee.createChannel({
    id: DISPATCH_STOP_CHANNEL_ID,
    name: i18next.t('translations:dispatch_stop_channel'),
    importance: AndroidImportance.HIGH,
    visibility: AndroidVisibility.PUBLIC,
    sound: 'default',
  });
};

// Which notices were shown while the app runs (stop id and kind), so the live copy and the push post once.
const shown = new Set<string>();

const shownKey = (stopId: string, kind: DispatchStopNotice['kind']) =>
  `${stopId}|${kind}`;

// Pushes can arrive out of order: a STOPPED that comes after its own RESTARTED is stale (dispatch is already on), so
// it is dropped rather than ringing over "Dispatch restarted" (row 207 review).
const isStale = (notice: DispatchStopNotice, kindShown: string | undefined) =>
  notice.kind === kindShown ||
  (notice.kind === 'STOPPED' && kindShown === 'RESTARTED');

// The memory above is lost when Android ends the app's process, so the tray is asked too: the stop's notice there
// carries the kind it was posted with. Never throws: a tray that cannot be read counts as empty.
const kindInTray = async (stopId: string): Promise<string | undefined> => {
  try {
    const displayed = await notifee.getDisplayedNotifications();
    const kind = displayed.find(item => item.id === notificationId(stopId))
      ?.notification?.data?.kind;
    return typeof kind === 'string' ? kind : undefined;
  } catch {
    return undefined;
  }
};

export const showDispatchStopNotice = async (
  notice: DispatchStopNotice,
): Promise<void> => {
  const key = shownKey(notice.stopId, notice.kind);
  if (
    shown.has(key) ||
    (notice.kind === 'STOPPED' &&
      shown.has(shownKey(notice.stopId, 'RESTARTED')))
  ) {
    return;
  }
  // Marked before the first await, so the two copies arriving together post one notice; given back on failure.
  shown.add(key);
  try {
    if (isStale(notice, await kindInTray(notice.stopId))) {
      // Already in the tray, or overtaken by its restart: keep the mark, post nothing.
      return;
    }
    await ensureChannel();
    const text = dispatchStopNoticeText(
      notice,
      i18next.t.bind(i18next) as Translate,
    );
    await notifee.displayNotification({
      id: notificationId(notice.stopId),
      title: text.title,
      body: text.body ? notificationText(text.body) : undefined,
      android: {
        smallIcon: SMALL_ICON,
        channelId: DISPATCH_STOP_CHANNEL_ID,
        importance: AndroidImportance.HIGH,
        pressAction: { id: 'default' },
      },
      ios: { sound: 'default' },
      // Read back by kindInTray after the app's process was ended and started again.
      data: { kind: notice.kind },
    });
  } catch (error) {
    shown.delete(key);
    throw error;
  }
};

// A message from the live connection or a push: read the stop again (the banner), then show the notice. The
// refetch goes first, so a notice that cannot be posted never stops it.
export const receiveDispatchStopNotice = async (
  raw: unknown,
  queryClient: QueryClient,
): Promise<void> => {
  const notice = parseDispatchStopNotice(raw);
  if (!notice) {
    return;
  }
  queryClient.invalidateQueries({ queryKey: [QueryKeys.dispatchState] });
  await showDispatchStopNotice(notice);
};

// For tests only: forget which notices were posted.
export const resetDispatchStopNoticesForTests = (): void => {
  shown.clear();
};

// At logout and session end: forget them and take them out of the shade, so the next rider never sees them.
// Never throws.
export const clearDispatchStopNotices = (): void => {
  shown.clear();
  notifee
    .getDisplayedNotifications()
    .then(displayed =>
      Promise.all(
        displayed
          .filter(item => item.id?.startsWith(NOTIFICATION_ID_PREFIX))
          .map(item => notifee.cancelNotification(item.id as string)),
      ),
    )
    .catch(error =>
      console.log(
        'Could not clear the dispatch stop notifications',
        (error as Error)?.message,
      ),
    );
};
