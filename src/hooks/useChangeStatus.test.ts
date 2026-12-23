import { act, cleanup, renderHook } from '@testing-library/react-native';
import { UserStatus } from '@app/types/types';
import {
  resetModalCallbacksForTests,
  runStatusConfirm,
} from '@app/navigation/modalCallbacks';
import * as locationForOnline from '@app/services/locationForOnline';
import * as goOnlineChecks from '@app/services/offerPush/goOnlineChecks';
import { canChangeStatus, useChangeStatus } from './useChangeStatus';

let mockUserStatus: UserStatus | undefined = UserStatus.Offline;
const mockUpdateStatus = jest.fn();
const mockRequestLocationPermission = jest.fn();

jest.mock('@app/hooks/useUser', () => () => ({
  user: mockUserStatus ? { id: 'rider-1', status: mockUserStatus } : undefined,
  updateStatus: (...args: any[]) => mockUpdateStatus(...args),
}));

jest.mock('@app/hooks/useLocationPermission', () => ({
  useLocationPermission: () => ({
    requestLocationPermission: () => mockRequestLocationPermission(),
  }),
}));

// Spec 0084 (AC-5): the single shared status change hook used by Home's bar, panel, StatusSheet,
// and the old side menu.
describe('useChangeStatus and canChangeStatus (spec 0084, AC-5)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetModalCallbacksForTests();
    mockUserStatus = UserStatus.Offline;
  });

  afterEach(() => {
    cleanup();
    resetModalCallbacksForTests();
    jest.restoreAllMocks();
  });

  describe('canChangeStatus', () => {
    it('disallows changing to the same status', () => {
      expect(canChangeStatus(UserStatus.Online, UserStatus.Online)).toBe(false);
      expect(canChangeStatus(UserStatus.LastCall, UserStatus.LastCall)).toBe(
        false,
      );
      expect(canChangeStatus(UserStatus.Offline, UserStatus.Offline)).toBe(
        false,
      );
    });

    it('offers Last call only while Online or on Last call (never from Offline)', () => {
      expect(canChangeStatus(UserStatus.Offline, UserStatus.LastCall)).toBe(
        false,
      );
      expect(canChangeStatus(UserStatus.Online, UserStatus.LastCall)).toBe(
        true,
      );
    });

    it('allows Online and Offline from any other status', () => {
      expect(canChangeStatus(UserStatus.Offline, UserStatus.Online)).toBe(true);
      expect(canChangeStatus(UserStatus.LastCall, UserStatus.Online)).toBe(
        true,
      );
      expect(canChangeStatus(UserStatus.Online, UserStatus.Offline)).toBe(true);
      expect(canChangeStatus(UserStatus.LastCall, UserStatus.Offline)).toBe(
        true,
      );
    });
  });

  describe('useChangeStatus', () => {
    it('does nothing when selecting the current status or Last call from Offline', () => {
      const openConfirm = jest.fn();
      mockUserStatus = UserStatus.Offline;
      const { result } = renderHook(() => useChangeStatus(openConfirm));

      result.current(UserStatus.Offline);
      result.current(UserStatus.LastCall);

      expect(openConfirm).not.toHaveBeenCalled();
      expect(mockUpdateStatus).not.toHaveBeenCalled();
    });

    it('runs location check then prepareToGoOnline before updating to Online', async () => {
      const order: string[] = [];
      jest
        .spyOn(locationForOnline, 'confirmLocationForOnline')
        .mockImplementation(async requestFn => {
          order.push('confirmLocationForOnline');
          requestFn();
          return true;
        });
      jest
        .spyOn(goOnlineChecks, 'prepareToGoOnline')
        .mockImplementation(async () => {
          order.push('prepareToGoOnline');
        });
      mockUpdateStatus.mockImplementation(status => {
        order.push(`updateStatus:${status}`);
      });

      const openConfirm = jest.fn();
      mockUserStatus = UserStatus.Offline;
      const { result } = renderHook(() => useChangeStatus(openConfirm));

      result.current(UserStatus.Online);
      expect(openConfirm).toHaveBeenCalledWith(UserStatus.Online);
      expect(mockUpdateStatus).not.toHaveBeenCalled();

      await act(async () => {
        runStatusConfirm(UserStatus.Online);
      });

      expect(mockRequestLocationPermission).toHaveBeenCalledTimes(1);
      expect(order).toEqual([
        'confirmLocationForOnline',
        'prepareToGoOnline',
        'updateStatus:ONLINE',
      ]);
    });

    it('stops and never calls prepareToGoOnline or updateStatus when location is refused (failure case)', async () => {
      jest
        .spyOn(locationForOnline, 'confirmLocationForOnline')
        .mockResolvedValue(false);
      const prepareSpy = jest
        .spyOn(goOnlineChecks, 'prepareToGoOnline')
        .mockResolvedValue(undefined);

      const openConfirm = jest.fn();
      mockUserStatus = UserStatus.Offline;
      const { result } = renderHook(() => useChangeStatus(openConfirm));

      result.current(UserStatus.Online);
      await act(async () => {
        runStatusConfirm(UserStatus.Online);
      });

      expect(prepareSpy).not.toHaveBeenCalled();
      expect(mockUpdateStatus).not.toHaveBeenCalled();
    });

    it('skips Online checks when confirming Last call or Offline', async () => {
      const locSpy = jest.spyOn(locationForOnline, 'confirmLocationForOnline');
      const prepareSpy = jest.spyOn(goOnlineChecks, 'prepareToGoOnline');
      const openConfirm = jest.fn();
      mockUserStatus = UserStatus.Online;

      const { result } = renderHook(() => useChangeStatus(openConfirm));

      result.current(UserStatus.LastCall);
      expect(openConfirm).toHaveBeenCalledWith(UserStatus.LastCall);
      await act(async () => {
        runStatusConfirm(UserStatus.LastCall);
      });
      expect(mockUpdateStatus).toHaveBeenCalledWith(UserStatus.LastCall);

      result.current(UserStatus.Offline);
      expect(openConfirm).toHaveBeenCalledWith(UserStatus.Offline);
      await act(async () => {
        runStatusConfirm(UserStatus.Offline);
      });
      expect(mockUpdateStatus).toHaveBeenCalledWith(UserStatus.Offline);

      expect(locSpy).not.toHaveBeenCalled();
      expect(prepareSpy).not.toHaveBeenCalled();
    });
  });
});
