import axios from 'axios';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { QueryKeys } from '@app/utilities/queryKeys';
import useUser from '@app/hooks/useUser';
import { endThisSignIn } from '@app/services/account/accountApi';
import { showDialog } from '@app/services/dialog';
import { waitingCount } from '@app/services/jobStepOutbox';
import { cancelAllOfferAlerts } from '@app/services/offerPush/offerAlert';
import { unregisterThisPhone } from '@app/services/offerPush/registration';
import { clearSavedQueries } from '@app/services/queryPersistence';
import { services } from '@app/services/service';
import { markLoggingOut } from '@app/services/session';
import { clearSession } from '@app/services/sessionStore';
import { syncShiftReminders } from '@app/services/shifts/shiftReminder';
import {
  isSharing,
  loadSosRecord,
  stopSosForLogout,
} from '@app/services/sosStore';
import { UserStatus } from '@app/types/types';
import { LOGOUT_OFFLINE_TIMEOUT_MS } from '@app/utilities/constants';

// Spec 0088 (AC-9): what a tap on Log out does, moved whole from the old side menu. It returns the
// function the button calls; the order of the steps matters.
export const useLogout = () => {
  const { t } = useTranslation();
  const { user } = useUser();
  const queryClient = useQueryClient();

  const logOut = async (): Promise<void> => {
    // Take this phone off the rider's push list first, while the session
    // still works (spec 0003, AC-1), so the next person to log in here never
    // gets this rider's offers. It waits at most 3 s and never stops logout.
    await unregisterThisPhone(LOGOUT_OFFLINE_TIMEOUT_MS);
    // Then go Offline, while the session still works (spec 0002, AC-6): the
    // server then ends any offer this rider holds at once and gives it to the
    // next rider, instead of it waiting on a phone that has logged out.
    let serverAnswers = true;
    try {
      // At most 3 s, not the client's usual 10 s.
      await services.userService.setUserStatus(UserStatus.Offline, {
        timeoutMs: LOGOUT_OFFLINE_TIMEOUT_MS,
      });
    } catch (error) {
      // No network, or no answer within 3 s. Logging out must still work, so
      // carry on; an offer left behind still ends at its deadline when expiry
      // is on, and the next login starts Offline.
      // Only its text: the whole error carries the token it was sent with (spec 0118, AC-14).
      console.log('Could not go Offline before logging out', String(error));
      serverAnswers = axios.isAxiosError(error) && !!error.response;
    }
    // From here a refused request is this log out's own doing, so it says nothing (row 428 review). Not earlier: the
    // two calls above may still need to renew the session.
    markLoggingOut();
    // Spec 0117 (AC-11): last, end this phone's sign in, because nothing works without it. Skipped when the
    // server just gave no answer, so a phone with no signal waits no longer than before; its sign in then
    // stays in the rider's list until another phone signs it out or it expires.
    if (serverAnswers) {
      await endThisSignIn(LOGOUT_OFFLINE_TIMEOUT_MS).catch(error =>
        console.log('Could not end this sign in', String(error)),
      );
    }
    await clearSession();
    // Nothing may keep ringing on a phone nobody is logged in on. A failure here must not stop the log out half way.
    await cancelAllOfferAlerts().catch(() => undefined);
    // Nor remind anyone of this rider's shifts (spec 0027, row 78 review).
    await syncShiftReminders([], 0).catch(() => undefined);
    // An active SOS stops being shared (spec 0022, AC-12); a start the
    // server has not had yet waits for this rider's next login.
    if (user?.id) {
      await stopSosForLogout(user.id).catch(error =>
        console.log('Could not stop the SOS before logging out', String(error)),
      );
    }
    services.logout();
    // Another person's name and phone: dropped, not read again (spec 0089, AC-9).
    queryClient.removeQueries({ queryKey: [QueryKeys.emergencyContact] });
    queryClient.resetQueries();
    // The deliveries and earnings kept on the phone for reading offline go
    // too, so the next rider here never sees them (spec 0009, AC-11).
    await clearSavedQueries();
  };

  // A step tapped with no signal is part of the rider's pay record: it can
  // only be sent with this rider's login, so logging out waits for it
  // (spec 0009, AC-8). Reading the count waits for the stored list.
  // If the stored list cannot be read, logout waits too (it fails closed):
  // a step that cannot be counted may still be waiting (row 20 review).
  return async (): Promise<void> => {
    let waiting = 0;
    try {
      waiting = user?.id ? await waitingCount(user.id) : 0;
    } catch (error) {
      console.log('Could not read the job step outbox before logout', error);
      showDialog({
        title: t('translations:logout_waiting_title'),
        body: t('translations:logout_outbox_unreadable'),
      });
      return;
    }
    if (waiting > 0) {
      showDialog({
        title: t('translations:logout_waiting_title'),
        body: t('translations:logout_waiting_body', { count: waiting }),
      });
      return;
    }
    // During an active SOS, logging out stops the sharing: say so first
    // (spec 0022, AC-12). The co-op still sees the SOS until they close it.
    const sos = user?.id
      ? await loadSosRecord(user.id).catch(() => undefined)
      : undefined;
    if (isSharing(sos)) {
      showDialog({
        title: t('translations:sos_logout_title'),
        body: t('translations:sos_logout_body'),
        buttons: [
          {
            text: t('translations:sos_logout_confirm'),
            tone: 'destructive',
            onPress: logOut,
          },
          { text: t('translations:cancel'), tone: 'cancel' },
        ],
      });
      return;
    }
    showDialog({
      title: t('translations:logout_confirm_title'),
      body: t('translations:logout_confirm_body'),
      buttons: [
        // Row 237: the button names the act, not "Yes".
        { text: t('translations:logout_confirm_button'), onPress: logOut },
        { text: t('translations:cancel'), tone: 'cancel' },
      ],
    });
  };
};
