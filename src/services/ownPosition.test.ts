import { AppState, AppStateStatus } from 'react-native';
import { act, cleanup, renderHook } from '@testing-library/react-native';
import {
  getOwnPosition,
  setOwnPosition,
  useOwnPosition,
} from './ownPosition';

describe('ownPosition service (spec 0018, AC-5, row 435)', () => {
  let appStateListeners: Array<(state: AppStateStatus) => void> = [];
  let removeMock: jest.Mock;

  beforeEach(() => {
    appStateListeners = [];
    removeMock = jest.fn();
    AppState.currentState = 'active';
    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((event: string, listener: any) => {
        if (event === 'change') {
          appStateListeners.push(listener);
        }
        return {
          remove: () => {
            removeMock();
            appStateListeners = appStateListeners.filter(l => l !== listener);
          },
        } as any;
      });
  });

  afterEach(() => {
    cleanup();
    setOwnPosition(null);
    jest.restoreAllMocks();
  });

  const setAppState = (state: AppStateStatus) => {
    AppState.currentState = state;
    act(() => {
      appStateListeners.forEach(listener => listener(state));
    });
  };

  it('sets and gets the own position, and clears with null', () => {
    expect(getOwnPosition()).toBeNull();

    setOwnPosition({ latitude: 39.3622, longitude: 22.9425 });
    expect(getOwnPosition()).toEqual({ latitude: 39.3622, longitude: 22.9425 });

    setOwnPosition(null);
    expect(getOwnPosition()).toBeNull();
  });

  it('notifies useOwnPosition subscribers and redraws for each new position while in front', () => {
    let renders = 0;
    const { result, unmount } = renderHook(() => {
      renders += 1;
      return useOwnPosition(true);
    });

    expect(result.current).toBeNull();
    expect(renders).toBe(1);

    act(() => {
      setOwnPosition({ latitude: 39.365, longitude: 22.948 });
    });

    expect(result.current).toEqual({ latitude: 39.365, longitude: 22.948 });
    expect(renders).toBe(2);

    act(() => {
      setOwnPosition({ latitude: 39.366, longitude: 22.949 });
    });

    expect(result.current).toEqual({ latitude: 39.366, longitude: 22.949 });
    expect(renders).toBe(3);

    act(() => {
      setOwnPosition(null);
    });

    expect(result.current).toBeNull();
    expect(renders).toBe(4);

    unmount();
    expect(removeMock).toHaveBeenCalledTimes(1);
    // After unmount, setting position does not throw
    expect(() => {
      setOwnPosition({ latitude: 39.37, longitude: 22.95 });
    }).not.toThrow();
  });

  it('while hidden (inFront = false), does not redraw for new positions and gives the newest one on return', () => {
    const start = { latitude: 39.361, longitude: 22.941 };
    const middle = { latitude: 39.362, longitude: 22.942 };
    const newest = { latitude: 39.363, longitude: 22.943 };
    setOwnPosition(start);

    let renders = 0;
    const { result, rerender } = renderHook(
      ({ inFront }: { inFront: boolean }) => {
        renders += 1;
        return useOwnPosition(inFront);
      },
      { initialProps: { inFront: true } },
    );

    expect(result.current).toEqual(start);

    // Hide the screen (rider switched to another tab).
    rerender({ inFront: false });
    const rendersWhenHidden = renders;

    act(() => {
      setOwnPosition(middle);
      setOwnPosition(newest);
    });

    // No redraws while hidden; keeps showing the last position seen.
    expect(renders).toBe(rendersWhenHidden);
    expect(result.current).toEqual(start);

    // Returning to the front delivers the newest position right away.
    rerender({ inFront: true });
    expect(result.current).toEqual(newest);
  });

  it('while the app is in the background, does not redraw for new positions and gives the newest one on return to active', () => {
    const start = { latitude: 39.361, longitude: 22.941 };
    const middle = { latitude: 39.362, longitude: 22.942 };
    const newest = { latitude: 39.363, longitude: 22.943 };
    setOwnPosition(start);

    let renders = 0;
    const { result } = renderHook(() => {
      renders += 1;
      return useOwnPosition(true);
    });

    expect(result.current).toEqual(start);

    // App goes to the background (e.g. rider opened Google Maps).
    setAppState('background');
    const rendersInBackground = renders;

    act(() => {
      setOwnPosition(middle);
      setOwnPosition(newest);
    });

    // No redraws in the background; keeps the old snapshot.
    expect(renders).toBe(rendersInBackground);
    expect(result.current).toEqual(start);

    // App returns to active: listener wakes the hook and gives the newest position.
    setAppState('active');
    expect(result.current).toEqual(newest);
    expect(renders).toBe(rendersInBackground + 1);
  });
});
