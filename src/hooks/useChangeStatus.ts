import { useTranslation } from 'react-i18next';
import { FlagCheckeredIcon } from 'phosphor-react-native/src/icons/FlagCheckered';
import { MopedIcon } from 'phosphor-react-native/src/icons/Moped';
import { PowerIcon } from 'phosphor-react-native/src/icons/Power';
import { useQueryClient } from '@tanstack/react-query';
import { QueryKeys } from '@app/utilities/queryKeys';
import { UserStatus } from '@app/types/types';
import useUser from '@app/hooks/useUser';
import { useLocationPermission } from '@app/hooks/useLocationPermission';
import { prepareToGoOnline } from '@app/services/offerPush/goOnlineChecks';
import { confirmLocationForOnline } from '@app/services/locationForOnline';
import { showDialog } from '@app/services/dialog';

// Last call says "after the next order I stop", so it is no choice for a rider who is Offline.
export const canChangeStatus = (from: UserStatus, to: UserStatus): boolean =>
  from !== to && !(from === UserStatus.Offline && to === UserStatus.LastCall);

// What the question says for each status, and its button's colour (spec 0084, AC-9). `Record<UserStatus,
// ...>` makes TypeScript insist on an entry for every status, and `as const` keeps the exact words.
const QUESTIONS = {
  [UserStatus.Online]: {
    icon: MopedIcon,
    title: 'translations:going_online',
    body: 'translations:start_recieving_orders',
    yes: 'translations:go_online',
    tone: 'online',
  },
  [UserStatus.LastCall]: {
    icon: FlagCheckeredIcon,
    title: 'translations:going_last_call',
    body: 'translations:ending_soon',
    yes: 'translations:confirm_last_call',
    tone: 'lastCall',
  },
  [UserStatus.Offline]: {
    icon: PowerIcon,
    title: 'translations:going_offline',
    // Row 224: only what it does, never a word to stay.
    body: 'translations:offline_no_new_offers',
    yes: 'translations:go_offline',
    tone: undefined,
  },
} as const;

// Spec 0084 (AC-5): the one way to ask for a new status, shared by Home's panel and the status sheet. A
// custom hook is a function that may use other hooks; it returns the function the screens call.
export const useChangeStatus = () => {
  const { t } = useTranslation();
  const { user, updateStatus } = useUser();
  const { requestLocationPermission } = useLocationPermission();
  const queryClient = useQueryClient();
  const current = user?.status ?? UserStatus.Offline;

  const change = async (newStatus: UserStatus): Promise<void> => {
    if (newStatus === UserStatus.Online) {
      // Location first: refused, the rider stays as they are and is told why (row 17, spec 0039,
      // AC-16). Then, the first time, ask for the alert permissions; every time, warn if the phone
      // is on silent (spec 0003, AC-8, AC-9). The rider decides; either answer goes Online.
      if (
        !(await confirmLocationForOnline(() => requestLocationPermission()))
      ) {
        return;
      }
      await prepareToGoOnline();
    }
    // The rider may have logged out while a question was open.
    if (queryClient.getQueryData([QueryKeys.user])) {
      updateStatus(newStatus);
    }
  };

  return (newStatus: UserStatus): void => {
    if (!canChangeStatus(current, newStatus)) {
      return;
    }
    const { icon, title, body, yes, tone } = QUESTIONS[newStatus];
    showDialog({
      icon,
      title: t(title),
      body: t(body),
      buttons: [
        // It still works after the status sheet that asked has closed: nothing in it draws.
        {
          text: t(yes),
          tone,
          onPress: () => {
            change(newStatus).catch(error =>
              console.log('Could not change the status', error),
            );
          },
        },
        { text: t('translations:cancel'), tone: 'cancel' },
      ],
    });
  };
};
