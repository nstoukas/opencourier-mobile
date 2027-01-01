import { act, cleanup, renderHook } from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { setLatestFix } from '@app/services/latestFix';
import { useWeakSignal } from './useWeakSignal';

// Row 435: `useWeakSignal` keeps the exact weak-signal limits from `utilities/weakSignal.ts`
// (precise: >50 m weak, <=30 m good; rough: >150 m weak, <=100 m good) and only redraws when
// the rounded answer actually changes, never on every new GPS fix.
describe('useWeakSignal (row 435)', () => {
  const pushFix = (
    accuracyMetres: number | null,
    askedRough = false,
    step = 0,
  ) => {
    act(() => {
      setLatestFix({
        latitude: 39.36 + step * 0.0001,
        longitude: 22.94 + step * 0.0001,
        accuracyMetres,
        at: 1_000_000 + step * 1000,
        askedRough,
      });
    });
  };

  beforeEach(() => {
    setLatestFix(null);
  });

  afterEach(() => {
    cleanup();
    setLatestFix(null);
  });

  it('follows the precise limits (weak past 50 m, good again at 30 m) and produces the same notice words', () => {
    const { result } = renderHook(() => useWeakSignal());

    expect(result.current).toBeNull();

    // 50 m is at the edge, still good.
    pushFix(50, false, 1);
    expect(result.current).toBeNull();

    // Past 50 m -> weak, rounded up to the next 10 m.
    pushFix(51, false, 2);
    expect(result.current).toBe(60);
    expect(
      i18n.t('translations:weak_signal_line', { metres: result.current }),
    ).toBe('You may be 60 m off');

    // Between 30 m and 50 m while already weak -> stays weak.
    pushFix(31, false, 3);
    expect(result.current).toBe(40);
    expect(
      i18n.t('translations:weak_signal_line', { metres: result.current }),
    ).toBe('You may be 40 m off');

    // 30 m -> good again.
    pushFix(30, false, 4);
    expect(result.current).toBeNull();

    // 40 m after becoming good -> stays good (hysteresis).
    pushFix(40, false, 5);
    expect(result.current).toBeNull();

    // A fix with no accuracy never warns.
    pushFix(null, false, 6);
    expect(result.current).toBeNull();
  });

  it('follows the rough limits (weak past 150 m, good again at 100 m)', () => {
    const { result } = renderHook(() => useWeakSignal());

    pushFix(150, true, 1);
    expect(result.current).toBeNull();

    pushFix(151, true, 2);
    expect(result.current).toBe(160);

    // Above 100 m while already weak -> stays weak.
    pushFix(101, true, 3);
    expect(result.current).toBe(110);

    // 100 m -> good again.
    pushFix(100, true, 4);
    expect(result.current).toBeNull();

    // 120 m after becoming good -> stays good.
    pushFix(120, true, 5);
    expect(result.current).toBeNull();
  });

  it('does not redraw when new positions give the same answer', () => {
    let renders = 0;
    const { result } = renderHook(() => {
      renders += 1;
      return useWeakSignal();
    });

    expect(result.current).toBeNull();
    expect(renders).toBe(1);

    // Multiple good fixes with different coordinates and accuracies -> still null, 0 extra redraws.
    pushFix(10, false, 1);
    pushFix(18, false, 2);
    pushFix(29, false, 3);
    expect(result.current).toBeNull();
    expect(renders).toBe(1);

    // Weak signal arrives -> 1 redraw (returns 70).
    pushFix(62, false, 4);
    expect(result.current).toBe(70);
    expect(renders).toBe(2);

    // Another weak fix rounding to the same 70 m bucket -> 0 extra redraws.
    pushFix(68, false, 5);
    pushFix(61, false, 6);
    expect(result.current).toBe(70);
    expect(renders).toBe(2);

    // Weak fix rounding to a new bucket (80 m) -> redraws once.
    pushFix(75, false, 7);
    expect(result.current).toBe(80);
    expect(renders).toBe(3);

    // Returns to good -> redraws once; further good fixes cause no redraw.
    pushFix(25, false, 8);
    expect(result.current).toBeNull();
    expect(renders).toBe(4);

    pushFix(12, false, 9);
    expect(result.current).toBeNull();
    expect(renders).toBe(4);
  });
});
