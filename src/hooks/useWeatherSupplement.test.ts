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

const dispatchWith = (
  weatherSupplement?: WeatherSupplementView | null,
): DispatchState => ({
  current: null,
  next: null,
  ...(weatherSupplement !== undefined ? { weatherSupplement } : {}),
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
});
