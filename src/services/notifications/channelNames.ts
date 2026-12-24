import { Platform } from 'react-native';
import notifee from '@notifee/react-native';
import i18next from 'i18next';
import { languageReady } from '@app/localization/i18n';
import { ONLINE_CHANNEL_ID } from '@app/services/onlineService';
import { REMINDER_CHANNEL_ID } from '@app/services/offerReminder';
import { AUTO_ACCEPTED_CHANNEL_ID } from '@app/services/offerPush/autoAccepted';
import {
  NOTICES_CHANNEL_ID,
  OFFERS_CALM_CHANNEL_ID,
  OFFERS_CHANNEL_ID,
  OFFERS_INSISTENT_CHANNEL_ID,
} from '@app/services/offerPush/offerAlert';
import { READY_CHANNEL_ID } from '@app/services/readyNotice/readyNotice';
import { CANCELLED_JOBS_CHANNEL_ID } from '@app/services/cancelledJobs/cancelledJobs';
import { SHIFT_REMINDER_CHANNEL_ID } from '@app/services/shifts/shiftReminder';
import { REMOVAL_CHANNEL_ID } from '@app/services/removalNotice/removalNotice';
import { MESSAGES_CHANNEL_ID } from '@app/services/chat/chatNotice';
import { SPLIT_CHANNEL_ID } from '@app/services/splitNotice/splitNotice';
import { JOB_FINISHED_CHANNEL_ID } from '@app/services/jobFinished/jobFinished';
import { JOB_ACCEPTED_CHANNEL_ID } from '@app/services/jobAccepted/jobAccepted';
import { DISPATCH_STOP_CHANNEL_ID } from '@app/services/dispatchStopNotice/dispatchStopNotice';

// Row 237 (test round F13): Android shows each notification channel under the name it was given when
// the app last made it, so a channel made while the app spoke English stayed "Dispatch stops" after the
// rider chose Greek. Every channel the app makes, by id, with the key of its name.
// A new channel must be added here too.
export const CHANNEL_NAME_KEYS: Record<string, string> = {
  [ONLINE_CHANNEL_ID]: 'online_service_channel',
  [REMINDER_CHANNEL_ID]: 'offer_reminder_channel',
  [AUTO_ACCEPTED_CHANNEL_ID]: 'auto_accepted_channel',
  [OFFERS_CHANNEL_ID]: 'offer_alert_channel',
  [OFFERS_INSISTENT_CHANNEL_ID]: 'offer_alert_channel_insistent',
  [OFFERS_CALM_CHANNEL_ID]: 'offer_alert_channel_calm',
  [NOTICES_CHANNEL_ID]: 'offer_alert_channel_notices',
  [READY_CHANNEL_ID]: 'ready_channel',
  [CANCELLED_JOBS_CHANNEL_ID]: 'cancelled_channel',
  [SHIFT_REMINDER_CHANNEL_ID]: 'shift_reminder_channel',
  [REMOVAL_CHANNEL_ID]: 'removal_channel',
  [MESSAGES_CHANNEL_ID]: 'chat_channel',
  [SPLIT_CHANNEL_ID]: 'split_channel',
  [JOB_FINISHED_CHANNEL_ID]: 'job_finished_channel',
  [JOB_ACCEPTED_CHANNEL_ID]: 'job_accepted_channel',
  [DISPATCH_STOP_CHANNEL_ID]: 'dispatch_stop_channel',
};

/**
 * Renames every channel the phone already has into the language on show now. Making a channel that
 * exists already changes only its name and description on Android (its sound, vibration and the
 * rider's own settings stay), and it may lower the importance, so the channel's own importance is
 * passed back unchanged. Channels the phone has not made yet are left alone: each notice makes its
 * own, already in the right words. Never throws.
 */
export const renameNotificationChannels = async (): Promise<void> => {
  if (Platform.OS !== 'android') {
    return;
  }
  try {
    const channels = await notifee.getChannels();
    for (const channel of channels) {
      const key = CHANNEL_NAME_KEYS[channel.id];
      if (!key) {
        continue;
      }
      const name = i18next.t(`translations:${key}`);
      if (channel.name !== name) {
        await notifee.createChannel({
          id: channel.id,
          name,
          importance: channel.importance,
        });
      }
    }
  } catch (error) {
    console.log('Could not rename the notification channels', error);
  }
};

/**
 * Keeps the channel names in the app's language: once at start, after the saved language is read
 * (a phone that made its channels in English before keeps none of them in English), and on every
 * change of language in Settings. Called once from index.js.
 */
export const keepChannelNamesInLanguage = (): void => {
  i18next.on('languageChanged', () => {
    renameNotificationChannels();
  });
  languageReady.catch(() => undefined).then(() => renameNotificationChannels());
};
