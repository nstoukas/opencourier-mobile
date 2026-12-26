import { act, renderHook } from '@testing-library/react-native';
import {
  DispatchState,
  WeatherSupplementView,
} from '@app/hooks/useDispatchState';
import { useWeatherSupplement } from './useWeatherSupplement';

// Fixed Athens winter times (UTC+2) so no test depends on today's date or local timezone.
const STARTS_AT = '2026-12-26T13:00:00.000Z'; // 15:00 Athens
const ENDS_AT = '2026-12-26T15:00:00.000Z'; // 17:00 Athens

const supplement = (
  over: Partial<WeatherSupplementView> = {},
): WeatherSupplementView => ({
  weather: 'RAIN',
  percent: 20,
  startsAt: STARTS_AT,
  endsAt: ENDS_AT,
  message: 'Harsh weather: +20% on new orders, until 17:00',
  messageCode: 'WEATHER_SUPPLEMENT_RIDER',
  messageParams: { weather: 'RAIN', percent: 20, endsAt: ENDS_AT },
  ...over,
});

const HOUR_MS = 60 * 60 * 1000;

const dispatchWith = (
  weatherSupplement?: WeatherSupplementView | null,
  clockOffsetMs?: number,
): DispatchState => ({
  current: null,
  next: null,
  ...(weatherSupplement !== undefined ? { weatherSupplement } : {}),
  ...(clockOffsetMs !== undefined ? { clockOffsetMs } : {}),
});

// Spec 0112 (AC-3, AC-17): whether the harsh weather supplement is on right now,
// turning off at its end time without waiting for a new server answer.
describe('useWeatherSupplement (spec 0112, AC-3, AC-17)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('returns null when dispatch is undefined, weatherSupplement is null, or an older server omits it', () => {
    jest.setSystemTime(Date.parse('2026-12-26T14:00:00.000Z'));

    expect(
      renderHook(() => useWeatherSupplement(undefined)).result.current,
    ).toBeNull();
    expect(
      renderHook(() => useWeatherSupplement(dispatchWith(null))).result.current,
    ).toBeNull();
    expect(
      renderHook(() => useWeatherSupplement({ current: null, next: null }))
        .result.current,
    ).toBeNull();
  });

  it('stays on indefinitely when endsAt is null (until switched off by hand)', () => {
    jest.setSystemTime(Date.parse('2026-12-26T14:00:00.000Z'));
    const open = supplement({
      endsAt: null,
      message: 'Harsh weather: +20% on new orders',
      messageCode: 'WEATHER_SUPPLEMENT_RIDER_OPEN',
      messageParams: { weather: 'RAIN', percent: 20 },
    });

    const { result } = renderHook(() =>
      useWeatherSupplement(dispatchWith(open)),
    );
    expect(result.current).toEqual(open);

    // Hours later with no new server answer: still on.
    act(() => {
      jest.advanceTimersByTime(6 * 60 * 60 * 1000);
    });
    expect(result.current).toEqual(open);
  });

  it('stays on 1 second before endsAt and goes off at endsAt exactly with no new server answer', () => {
    // 10 seconds before 17:00 Athens (15:00:00Z).
    jest.setSystemTime(Date.parse('2026-12-26T14:59:50.000Z'));
    const active = supplement();
    const { result } = renderHook(() =>
      useWeatherSupplement(dispatchWith(active)),
    );

    expect(result.current).toEqual(active);

    // 1 second before endsAt (14:59:59Z): still shown.
    act(() => {
      jest.advanceTimersByTime(9000);
    });
    expect(result.current).toEqual(active);

    // At endsAt exactly (15:00:00Z): off without any new answer (AC-3).
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(result.current).toBeNull();
  });

  it('is never shown when endsAt has already passed or equals now', () => {
    // Exactly at endsAt (AC-3: at 17:00 exactly, it is already off).
    jest.setSystemTime(Date.parse(ENDS_AT));
    expect(
      renderHook(() => useWeatherSupplement(dispatchWith(supplement()))).result
        .current,
    ).toBeNull();

    // 1 second past endsAt.
    jest.setSystemTime(Date.parse('2026-12-26T15:00:01.000Z'));
    expect(
      renderHook(() => useWeatherSupplement(dispatchWith(supplement()))).result
        .current,
    ).toBeNull();
  });

  it('updates its timer when the admin extends endsAt', () => {
    jest.setSystemTime(Date.parse('2026-12-26T14:59:50.000Z'));
    const laterEnd = '2026-12-26T15:05:00.000Z';

    const { result, rerender } = renderHook(
      ({ state }: { state: DispatchState }) => useWeatherSupplement(state),
      { initialProps: { state: dispatchWith(supplement()) } },
    );

    expect(result.current).not.toBeNull();

    // Admin moves end time 5 minutes later before the first end arrives.
    rerender({ state: dispatchWith(supplement({ endsAt: laterEnd })) });

    // Past the old end time: still on.
    act(() => {
      jest.advanceTimersByTime(15_000);
    });
    expect(result.current?.endsAt).toBe(laterEnd);

    // At the new end time: off.
    act(() => {
      jest.advanceTimersByTime(5 * 60 * 1000);
    });
    expect(result.current).toBeNull();
  });

  it('clears the end timer and stays on past the old end when the admin removes endsAt (AC-4)', () => {
    // 10 seconds before the original end time (15:00:00Z).
    jest.setSystemTime(Date.parse('2026-12-26T14:59:50.000Z'));
    const open = supplement({
      endsAt: null,
      message: 'Harsh weather: +20% on new orders',
      messageCode: 'WEATHER_SUPPLEMENT_RIDER_OPEN',
      messageParams: { weather: 'RAIN', percent: 20 },
    });

    const { result, rerender } = renderHook(
      ({ state }: { state: DispatchState }) => useWeatherSupplement(state),
      { initialProps: { state: dispatchWith(supplement()) } },
    );

    expect(result.current?.endsAt).toBe(ENDS_AT);
    expect(jest.getTimerCount()).toBe(1);

    // Admin removes the end time before it arrives -> old timer is cleared.
    rerender({ state: dispatchWith(open) });
    expect(result.current).toEqual(open);
    expect(jest.getTimerCount()).toBe(0);

    // Past the old end time and hours later: stays on.
    act(() => {
      jest.advanceTimersByTime(15_000);
    });
    expect(result.current).toEqual(open);

    act(() => {
      jest.advanceTimersByTime(6 * HOUR_MS);
    });
    expect(result.current).toEqual(open);
  });

  it('starts a timer and goes off at the new end when the admin sets endsAt on a period that had none (AC-4)', () => {
    jest.setSystemTime(Date.parse('2026-12-26T14:59:50.000Z'));
    const open = supplement({
      endsAt: null,
      message: 'Harsh weather: +20% on new orders',
      messageCode: 'WEATHER_SUPPLEMENT_RIDER_OPEN',
      messageParams: { weather: 'RAIN', percent: 20 },
    });
    const bounded = supplement({ endsAt: ENDS_AT });

    const { result, rerender } = renderHook(
      ({ state }: { state: DispatchState }) => useWeatherSupplement(state),
      { initialProps: { state: dispatchWith(open) } },
    );

    expect(result.current).toEqual(open);

    // 2 seconds later (14:59:52Z) the admin sets an end time at 15:00:00Z (8 s away).
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    rerender({ state: dispatchWith(bounded) });
    expect(result.current).toEqual(bounded);

    // 1 second before the newly set end time (14:59:59Z): still on.
    act(() => {
      jest.advanceTimersByTime(7000);
    });
    expect(result.current).toEqual(bounded);

    // Exactly at the newly set end time (15:00:00Z): goes off without another server answer.
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(result.current).toBeNull();
  });

  describe('server clock offset (clockOffsetMs, row 416 review)', () => {
    it('phone 2 hours fast: still shows the notice and drops it at the server end time', () => {
      // Server time is 14:59:50Z (10 s before ENDS_AT = 15:00:00Z); phone clock is 2 hours fast (16:59:50Z).
      jest.setSystemTime(Date.parse('2026-12-26T16:59:50.000Z'));
      const active = supplement();
      const { result } = renderHook(() =>
        useWeatherSupplement(dispatchWith(active, -2 * HOUR_MS)),
      );

      // Phone clock is almost 2 hours past ENDS_AT, yet the notice shows because the server is before ENDS_AT.
      expect(result.current).toEqual(active);

      // 1 second before the server end time (14:59:59Z server): still shown.
      act(() => {
        jest.advanceTimersByTime(9000);
      });
      expect(result.current).toEqual(active);

      // Exactly at the server end time (15:00:00Z server / 17:00:00Z phone): drops off.
      act(() => {
        jest.advanceTimersByTime(1000);
      });
      expect(result.current).toBeNull();
    });

    it('phone 2 hours slow: drops the notice at the server end time, not 2 hours later', () => {
      // Server time is 14:59:50Z (10 s before ENDS_AT = 15:00:00Z); phone clock is 2 hours slow (12:59:50Z).
      jest.setSystemTime(Date.parse('2026-12-26T12:59:50.000Z'));
      const active = supplement();
      const { result } = renderHook(() =>
        useWeatherSupplement(dispatchWith(active, 2 * HOUR_MS)),
      );

      expect(result.current).toEqual(active);

      // 1 second before server end time: still shown.
      act(() => {
        jest.advanceTimersByTime(9000);
      });
      expect(result.current).toEqual(active);

      // At server end time (15:00:00Z server, while phone clock is still 13:00:00Z): drops immediately.
      act(() => {
        jest.advanceTimersByTime(1000);
      });
      expect(result.current).toBeNull();
    });

    it('phone 2 hours slow when server is already at or past endsAt: never shows the notice', () => {
      // Server time is 15:00:00Z (= ENDS_AT); phone clock is 2 hours slow (13:00:00Z).
      jest.setSystemTime(Date.parse('2026-12-26T13:00:00.000Z'));
      expect(
        renderHook(() =>
          useWeatherSupplement(dispatchWith(supplement(), 2 * HOUR_MS)),
        ).result.current,
      ).toBeNull();
    });

    it('falls back to the phone clock when clockOffsetMs is omitted', () => {
      // Phone clock is 14:59:55Z (5 s before ENDS_AT) with no clockOffsetMs in DispatchState.
      jest.setSystemTime(Date.parse('2026-12-26T14:59:55.000Z'));
      const active = supplement();
      const { result } = renderHook(() =>
        useWeatherSupplement(dispatchWith(active)),
      );

      expect(result.current).toEqual(active);

      act(() => {
        jest.advanceTimersByTime(4000);
      });
      expect(result.current).toEqual(active);

      act(() => {
        jest.advanceTimersByTime(1000);
      });
      expect(result.current).toBeNull();
    });

    it('reschedules the timer when clockOffsetMs changes on a newer dispatch answer', () => {
      // Phone clock is 14:59:50Z. First answer has offset 0 (10 s left).
      jest.setSystemTime(Date.parse('2026-12-26T14:59:50.000Z'));
      const active = supplement();
      const { result, rerender } = renderHook(
        ({ state }: { state: DispatchState }) => useWeatherSupplement(state),
        { initialProps: { state: dispatchWith(active, 0) } },
      );

      expect(result.current).toEqual(active);

      // Next answer reveals the phone is actually 30 s fast (server is at 14:59:20Z -> 40 s left).
      rerender({ state: dispatchWith(active, -30_000) });

      // 15 s later (phone is 15:00:05Z, server is 14:59:35Z): still on.
      act(() => {
        jest.advanceTimersByTime(15_000);
      });
      expect(result.current).toEqual(active);

      // 25 s more (server hits 15:00:00Z): off.
      act(() => {
        jest.advanceTimersByTime(25_000);
      });
      expect(result.current).toBeNull();
    });
  });
});
