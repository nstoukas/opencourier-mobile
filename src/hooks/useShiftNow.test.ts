import { act, cleanup, renderHook } from '@testing-library/react-native';
import { useShifts } from '@app/hooks/useShifts';
import { useShiftNow } from './useShiftNow';

jest.mock('@app/hooks/useShifts', () => ({
  useShifts: jest.fn(),
}));

// Spec 0027 (AC-8) + Spec 0084 (AC-17): rules carried over from deleted ShiftBanner.test.tsx plus
// the key that changes at every shift start or end so a dismissed shift notice comes back.
describe('useShiftNow (spec 0027 AC-8, spec 0084 AC-17)', () => {
  const MIN = 60_000;
  // Friday 6 Nov 2026, 16:59 UTC.
  const phoneNow = Date.parse('2026-11-06T16:59:00.000Z');

  const booking = (startsAt: number, endsAt: number, endTime = '23:00') => ({
    id: 'b1',
    shiftSlotId: 'slot-1',
    date: '2026-11-06',
    startsAt: new Date(startsAt).toISOString(),
    endsAt: new Date(endsAt).toISOString(),
    startTime: '19:00',
    endTime,
    swapOfferedAt: null,
    dropUntil: '2026-11-06T05:00:00.000Z',
    dropUntilText: '07:00 today',
    slotRemoved: false,
  });

  const mockShifts = (
    myBookings: ReturnType<typeof booking>[],
    { shiftsOn = true, clockOffsetMs = 0 } = {},
  ) =>
    (useShifts as jest.Mock).mockReturnValue({
      shiftsOn,
      data: shiftsOn
        ? { serverNow: '', occurrences: [], myBookings, clockOffsetMs }
        : undefined,
    });

  beforeEach(() => {
    jest.useFakeTimers({ now: phoneNow });
    jest.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    jest.useRealTimers();
  });

  it('returns null while Shifts are off, even with saved bookings', () => {
    (useShifts as jest.Mock).mockReturnValue({
      shiftsOn: false,
      data: {
        serverNow: '',
        occurrences: [],
        myBookings: [booking(phoneNow - MIN, phoneNow + MIN)],
        clockOffsetMs: 0,
      },
    });
    const { result } = renderHook(() => useShiftNow(true));
    expect(result.current).toBeNull();
  });

  it('returns null with Shifts on and no schedule read yet, rather than a wrong Free notice (row 78 review)', () => {
    (useShifts as jest.Mock).mockReturnValue({
      shiftsOn: true,
      data: undefined,
    });
    const { result } = renderHook(() => useShiftNow(true));
    expect(result.current).toBeNull();
  });

  it('returns endTime: null when no booking is active, with key including the next change', () => {
    const start = phoneNow + 60 * MIN;
    mockShifts([booking(start, phoneNow + 300 * MIN)]);
    const { result } = renderHook(() => useShiftNow(true));
    expect(result.current).toEqual({ key: `free-${start}`, endTime: null });
  });

  it('returns the server endTime (including 24:00) during an active booking, keyed by endsAt', () => {
    const endsAt = phoneNow + 240 * MIN;
    mockShifts([booking(phoneNow - MIN, endsAt, '24:00')]);
    const { result } = renderHook(() => useShiftNow(true));
    expect(result.current).toEqual({
      key: `on-${new Date(endsAt).toISOString()}`,
      endTime: '24:00',
    });
  });

  it('uses the server clock offset (clockOffsetMs): booking started on server clock counts as on shift', () => {
    // Server is 5 minutes ahead; booking started 2 minutes ago on the server.
    const endsAt = phoneNow + 240 * MIN;
    mockShifts([booking(phoneNow + 3 * MIN, endsAt, '23:00')], {
      clockOffsetMs: 5 * MIN,
    });
    const { result } = renderHook(() => useShiftNow(true));
    expect(result.current?.endTime).toBe('23:00');
  });

  it('treats the exact end instant as free (half-open interval)', () => {
    mockShifts([booking(phoneNow - 240 * MIN, phoneNow)]);
    const { result } = renderHook(() => useShiftNow(true));
    expect(result.current).toEqual({ key: 'free-none', endTime: null });
  });

  it('switches from free -> on shift -> free on its own via timer with a new key at each boundary (AC-17)', () => {
    const start = phoneNow + MIN;
    const end = phoneNow + 61 * MIN;
    mockShifts([booking(start, end, '23:00')]);
    const { result } = renderHook(() => useShiftNow(true));

    const freeKeyBefore = result.current?.key;
    expect(result.current).toEqual({ key: `free-${start}`, endTime: null });

    // Just before start: still free.
    act(() => {
      jest.advanceTimersByTime(MIN - 10);
    });
    expect(result.current?.endTime).toBeNull();

    // Past start (timer fires 50 ms after): now on shift with a different key.
    act(() => {
      jest.advanceTimersByTime(100);
    });
    expect(result.current?.endTime).toBe('23:00');
    const onShiftKey = result.current?.key;
    expect(onShiftKey).not.toBe(freeKeyBefore);

    // Past end: back to free with yet another key.
    act(() => {
      jest.advanceTimersByTime(60 * MIN);
    });
    expect(result.current).toEqual({ key: 'free-none', endTime: null });
    expect(result.current?.key).not.toBe(onShiftKey);
  });

  it('passes inFront to useShifts', () => {
    mockShifts([]);
    renderHook(() => useShiftNow(false));
    expect(useShifts).toHaveBeenCalledWith(false);
  });
});
