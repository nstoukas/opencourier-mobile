import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, cleanup, renderHook } from '@testing-library/react-native';
import {
  clearDismissedNotices,
  dismissNotice,
  useDismissedNotices,
} from './dismissedNotices';
import { services } from './service';
import { clearRiderDataOnPhone } from './session';
import type { UClient } from './Client';

// Spec 0084 (AC-17) + binding value 5: dismissals live in memory only (nothing written to storage or
// sent), and are cleared on logout / new login so a dismissed notice returns after a new login.
describe('dismissedNotices store (spec 0084, AC-17)', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    clearDismissedNotices();
    await AsyncStorage.clear();
  });

  afterEach(() => {
    // Unmount hooks before clearing the module store (row 158).
    cleanup();
    clearDismissedNotices();
  });

  it('tracks dismissed notice ids in memory and updates subscribers', () => {
    const { result } = renderHook(() => useDismissedNotices());
    expect(result.current.size).toBe(0);

    act(() => {
      dismissNotice('shift-free-none');
    });
    expect(result.current.has('shift-free-none')).toBe(true);

    act(() => {
      dismissNotice('dispatch-soon-2026-12-23T18:00:00Z');
    });
    expect(result.current.has('shift-free-none')).toBe(true);
    expect(result.current.has('dispatch-soon-2026-12-23T18:00:00Z')).toBe(true);

    act(() => {
      clearDismissedNotices();
    });
    expect(result.current.size).toBe(0);
  });

  it('writes nothing to AsyncStorage (nothing about a dismissal is saved or sent, AC-17 & value 5)', () => {
    const setItemSpy = jest.spyOn(AsyncStorage, 'setItem');
    const multiSetSpy = jest.spyOn(AsyncStorage, 'multiSet');

    dismissNotice('shift-on-2026-12-23T23:00:00Z');
    clearDismissedNotices();

    expect(setItemSpy).not.toHaveBeenCalled();
    expect(multiSetSpy).not.toHaveBeenCalled();

    setItemSpy.mockRestore();
    multiSetSpy.mockRestore();
  });

  it('Services.logout() clears dismissed notices so they come back after a new login (AC-17)', () => {
    const { result } = renderHook(() => useDismissedNotices());

    act(() => {
      dismissNotice('shift-free-none');
      dismissNotice('dispatch-soon-2026-12-23T18:00:00Z');
    });
    expect(result.current.size).toBe(2);

    act(() => {
      services.logout();
    });
    expect(result.current.size).toBe(0);
  });

  // Spec 0084 AC-17 ("comes back ... after a new login") + AGENTS.md ("Anything kept per rider on
  // the phone is cleared in two places, logout() in services/Services.ts and endExpiredSession in
  // services/session.ts").
  it('clearRiderDataOnPhone() (expired session / upgrade gate) also clears dismissed notices', async () => {
    const { result } = renderHook(() => useDismissedNotices());

    act(() => {
      dismissNotice('shift-free-none');
      dismissNotice('dispatch-soon-2026-12-23T18:00:00Z');
    });
    expect(result.current.size).toBe(2);

    const mockHttp = {
      defaults: { headers: { common: { Authorization: 'Bearer tok' } } },
    } as unknown as UClient;

    await act(async () => {
      await clearRiderDataOnPhone(mockHttp);
    });

    expect(result.current.size).toBe(0);
  });
});
