import { UserStatus } from '@app/types/types';
import useUser from '@app/hooks/useUser';
import { useLocationPermission } from '@app/hooks/useLocationPermission';
import { setStatusConfirm } from '@app/navigation/modalCallbacks';
import { prepareToGoOnline } from '@app/services/offerPush/goOnlineChecks';
import { confirmLocationForOnline } from '@app/services/locationForOnline';

// Last call says "after the next order I stop", so it is no choice for a rider who is Offline.
export const canChangeStatus = (from: UserStatus, to: UserStatus): boolean =>
  from !== to && !(from === UserStatus.Offline && to === UserStatus.LastCall);

// Spec 0084 (AC-5): the one way to ask for a new status and confirm it, shared by Home's bar, its
// panel and the status sheet. A custom hook is a function that may use other hooks; it returns the
// function the screens call. `openConfirm` opens the popup, each screen in its own way.
export const useChangeStatus = (openConfirm: (status: UserStatus) => void) => {
  const { user, updateStatus } = useUser();
  const { requestLocationPermission } = useLocationPermission();
  const current = user?.status ?? UserStatus.Offline;

  return (newStatus: UserStatus): void => {
    if (!canChangeStatus(current, newStatus)) {
      return;
    }
    // It still works after the status sheet that asked has closed: nothing in it draws.
    // Row 237: the action is kept out of the navigation params (modalCallbacks.ts).
    setStatusConfirm(async () => {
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
      updateStatus(newStatus);
    });
    openConfirm(newStatus);
  };
};
