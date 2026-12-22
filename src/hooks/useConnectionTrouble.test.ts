import { act, cleanup, renderHook } from '@testing-library/react-native';
import { ConnectionStatus } from '@app/services/liveConnection';
import { useConnectionTrouble } from './useConnectionTrouble';

let mockStatus: ConnectionStatus = 'connected';
jest.mock('@app/services/socket', () => ({
  useConnectionStatus: () => mockStatus,
}));

// Spec 0084 (AC-16): lost connection warns only after 5 s from when it was lost, stays through
// retries (`connecting`), clears on `connected` or `off`, and warns at once on `refused`.
describe('useConnectionTrouble (spec 0084, AC-16)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockStatus = 'connected';
  });

  afterEach(() => {
    cleanup();
    jest.useRealTimers();
  });

  it('Critical scenario (AC-16): lost for 3 s says nothing, for 6 s says lost, and stays lost while retrying (connecting)', () => {
    mockStatus = 'disconnected';
    const { result, rerender } = renderHook(() => useConnectionTrouble());

    expect(result.current).toBe('none');

    // 3 s without a connection: still nothing.
    act(() => {
      jest.advanceTimersByTime(3000);
    });
    expect(result.current).toBe('none');

    // 6 s total (past 5 s): now says lost.
    act(() => {
      jest.advanceTimersByTime(3000);
    });
    expect(result.current).toBe('lost');

    // Retrying (`connecting`) does not hide the warning.
    mockStatus = 'connecting';
    rerender({});
    expect(result.current).toBe('lost');

    // Back to `connected` clears it immediately.
    mockStatus = 'connected';
    rerender({});
    expect(result.current).toBe('none');
  });

  it('coming back / retrying (`connecting`) mid-countdown does not restart the 5 s count', () => {
    mockStatus = 'disconnected';
    const { result, rerender } = renderHook(() => useConnectionTrouble());

    // Lost for 3 s, then reconnect attempt starts (`connecting`).
    act(() => {
      jest.advanceTimersByTime(3000);
    });
    expect(result.current).toBe('none');

    mockStatus = 'connecting';
    rerender({});

    // 2 s later (5 s total from initial loss) -> warns even though still `connecting`.
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(result.current).toBe('lost');
  });

  it('shows nothing while connecting for the first time or when connection is off', () => {
    mockStatus = 'connecting';
    const { result, rerender } = renderHook(() => useConnectionTrouble());

    act(() => {
      jest.advanceTimersByTime(10000);
    });
    expect(result.current).toBe('none');

    mockStatus = 'off';
    rerender({});
    act(() => {
      jest.advanceTimersByTime(10000);
    });
    expect(result.current).toBe('none');
  });

  it('clears a lost warning when status becomes off (e.g. Offline rider with no job)', () => {
    mockStatus = 'disconnected';
    const { result, rerender } = renderHook(() => useConnectionTrouble());

    act(() => {
      jest.advanceTimersByTime(5000);
    });
    expect(result.current).toBe('lost');

    mockStatus = 'off';
    rerender({});
    expect(result.current).toBe('none');
  });

  it('reports refused immediately with no 5 s delay, and clears on connected', () => {
    mockStatus = 'refused';
    const { result, rerender } = renderHook(() => useConnectionTrouble());

    expect(result.current).toBe('refused');

    mockStatus = 'connected';
    rerender({});
    expect(result.current).toBe('none');
  });

  it('cancels the pending 5 s timer if reconnected before 5 s, so a later disconnect starts fresh', () => {
    mockStatus = 'disconnected';
    const { result, rerender } = renderHook(() => useConnectionTrouble());

    act(() => {
      jest.advanceTimersByTime(4000);
    });
    expect(result.current).toBe('none');

    // Reconnects at 4 s -> timer cancelled.
    mockStatus = 'connected';
    rerender({});
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(result.current).toBe('none');

    // Disconnects again -> must wait a fresh 5 s.
    mockStatus = 'disconnected';
    rerender({});
    act(() => {
      jest.advanceTimersByTime(4999);
    });
    expect(result.current).toBe('none');

    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(result.current).toBe('lost');
  });

  it('does not start a second timer on a second disconnect before reconnecting', () => {
    // Disconnected at 0 s starts the 5 s timer.
    mockStatus = 'disconnected';
    const { result, rerender } = renderHook(() => useConnectionTrouble());
    expect(result.current).toBe('none');

    // Retrying (`connecting`) at 1 s leaves the original timer running.
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    mockStatus = 'connecting';
    rerender({});
    expect(result.current).toBe('none');

    // Disconnected again at 2 s must keep the original timer, not overwrite it and orphan the first.
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    mockStatus = 'disconnected';
    rerender({});
    expect(result.current).toBe('none');

    // Connected at 4 s cancels the single pending timer.
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    mockStatus = 'connected';
    rerender({});
    expect(result.current).toBe('none');

    // Advance to 5 s and then to 20 s total: no orphaned timer may fire after reconnect.
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(result.current).toBe('none');

    act(() => {
      jest.advanceTimersByTime(15000);
    });
    expect(result.current).toBe('none');
  });

  it('cleans up pending timer on unmount', () => {
    mockStatus = 'disconnected';
    const { unmount } = renderHook(() => useConnectionTrouble());
    unmount();

    expect(() => {
      act(() => {
        jest.advanceTimersByTime(10000);
      });
    }).not.toThrow();
  });
});
