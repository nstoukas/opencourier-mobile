import React from 'react';
import { ActivityIndicator } from 'react-native';
import {
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { setAppLocale } from '@app/utilities/locale';
import type { MyShiftBooking } from '@app/services/shifts/shiftsApi';
import { MyShift, shiftName } from './MyShift';

// Spec 0092 (AC-1): one of the rider's own shifts.
const booking = (over: Partial<MyShiftBooking> = {}): MyShiftBooking => ({
  id: 'mine-1',
  shiftSlotId: 'slot-fri',
  date: '2026-11-06',
  startsAt: '2026-11-06T17:00:00.000Z',
  endsAt: '2026-11-06T21:00:00.000Z',
  startTime: '19:00',
  endTime: '23:00',
  swapOfferedAt: null,
  dropUntil: '2026-11-06T05:00:00.000Z',
  dropUntilText: '07:00 today',
  slotRemoved: false,
  ...over,
});

const NAME = 'Friday 6 Nov, 19:00\u00a0–\u00a023:00';

// Before the drop deadline of the booking above.
const BEFORE = Date.parse('2026-11-02T10:00:00.000Z');
const OFFERED = { swapOfferedAt: '2026-11-02T00:00:00.000Z' };

describe('MyShift', () => {
  const onAsk = jest.fn();
  const show = (
    props: Partial<React.ComponentProps<typeof MyShift>> = {},
    over: Partial<MyShiftBooking> = {},
  ) =>
    render(
      <MyShift
        booking={booking(over)}
        now={BEFORE}
        busy={false}
        asked={null}
        onAsk={onAsk}
        {...props}
      />,
    );
  const titles = () =>
    screen
      .getAllByRole('button')
      .map(button => button.props.accessibilityLabel);

  beforeEach(() => jest.clearAllMocks());

  it('says the day and hours, "Booked" and until when it can be dropped', () => {
    show();

    expect(shiftName(booking())).toBe(NAME);
    expect(screen.getByText(NAME)).toBeTruthy();
    expect(screen.getByText('Booked')).toBeTruthy();
    expect(screen.getByText(/You can drop it until .*07:00/)).toBeTruthy();
    expect(titles()).toEqual([`Drop, ${NAME}`, `Offer swap, ${NAME}`]);
  });

  it("shows the server's own words when its time cannot be read", () => {
    show({}, { dropUntil: 'soon' });

    expect(screen.getByText('You can drop it until 07:00 today.')).toBeTruthy();
  });

  it('offered for a swap: says so instead, with Drop and Withdraw', () => {
    show({}, { swapOfferedAt: '2026-11-02T00:00:00.000Z' });

    expect(
      screen.getByText('Offered as a swap. Another rider can take it.'),
    ).toBeTruthy();
    expect(screen.queryByText('Booked')).toBeNull();
    expect(screen.queryByText(/You can drop it until/)).toBeNull();
    expect(titles()).toEqual([`Drop, ${NAME}`, `Withdraw swap, ${NAME}`]);
  });

  it('a removed slot: no swap button', () => {
    show({}, { slotRemoved: true });

    expect(titles()).toEqual([`Drop, ${NAME}`]);
  });

  it("a removed slot's offered booking can still be withdrawn", () => {
    show({}, { slotRemoved: true, swapOfferedAt: '2026-11-02T00:00:00.000Z' });

    expect(titles()).toEqual([`Drop, ${NAME}`, `Withdraw swap, ${NAME}`]);
  });

  it.each([
    ['Drop', {}, 'drop'],
    ['Offer swap', {}, 'swap'],
    [
      'Withdraw swap',
      { swapOfferedAt: '2026-11-02T00:00:00.000Z' },
      'swap/withdraw',
    ],
  ])('%s asks for it', (title, over, action) => {
    show({}, over);

    fireEvent.press(screen.getByText(title));
    expect(onAsk.mock.calls).toEqual([[action]]);
  });

  it('while the co-op answers, no button works and the pressed one spins', () => {
    show({ busy: true, asked: 'swap' });

    const [drop, swap] = screen.getAllByRole('button');
    for (const button of [drop, swap]) {
      expect(button.props.accessibilityState.disabled).toBe(true);
      fireEvent.press(button);
    }
    expect(onAsk).not.toHaveBeenCalled();
    expect(within(swap).UNSAFE_queryByType(ActivityIndicator)).toBeTruthy();
    expect(within(drop).UNSAFE_queryByType(ActivityIndicator)).toBeNull();
  });

  // The server's own rules.
  describe('after the deadline and after the start', () => {
    const at = (iso: string) => ({ now: Date.parse(iso) });

    it('after the drop deadline: no Drop and no sentence, but still the swap', () => {
      show(at('2026-11-06T05:00:01.000Z'));

      expect(titles()).toEqual([`Offer swap, ${NAME}`]);
      expect(screen.queryByText(/You can drop it until/)).toBeNull();
      expect(screen.getByText('Booked')).toBeTruthy();
    });

    it('at the deadline itself it can still be dropped', () => {
      show(at('2026-11-06T05:00:00.000Z'));
      expect(titles()).toEqual([`Drop, ${NAME}`, `Offer swap, ${NAME}`]);
    });

    it('after the deadline an offered one can still be withdrawn', () => {
      show(at('2026-11-06T06:00:00.000Z'), OFFERED);

      expect(titles()).toEqual([`Withdraw swap, ${NAME}`]);
      expect(
        screen.getByText('Offered as a swap. Another rider can take it.'),
      ).toBeTruthy();
    });

    it.each([
      ['as booked', {}],
      ['offered for a swap', OFFERED],
    ])('once started, %s: "Booked" and no button', (_name, over) => {
      show(at('2026-11-06T17:00:00.000Z'), over);

      expect(screen.queryByRole('button')).toBeNull();
      expect(screen.getByText('Booked')).toBeTruthy();
      expect(screen.queryByText(/You can drop it until|Offered as/)).toBeNull();
    });
  });
  // Row 379: the shift is often tomorrow's, so the deadline always names its day. 05:00 UTC is 07:00 in Athens.
  describe('the deadline names its day (row 379)', () => {
    afterEach(async () => {
      jest.useRealTimers();
      await i18n.changeLanguage('en');
    });

    it.each([
      ['en', '2026-11-06T01:00:00.000Z', /until 07:00 today\./],
      ['en', '2026-11-05T10:00:00.000Z', /until 07:00 tomorrow\./],
      ['en', '2026-11-02T10:00:00.000Z', /until 07:00 on 6 November\./],
      ['el', '2026-11-06T01:00:00.000Z', /τις 07:00 σήμερα\./],
      ['el', '2026-11-05T10:00:00.000Z', /τις 07:00 αύριο\./],
      ['el', '2026-11-02T10:00:00.000Z', /τις 07:00 στις 6 Νοεμβρίου\./],
    ])('in %s, read at %s', async (language, readAt, words) => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date(readAt));
      await i18n.changeLanguage(language);
      setAppLocale(language as 'en' | 'el');

      show({ now: Date.parse(readAt) });

      expect(screen.getByText(words)).toBeTruthy();
      setAppLocale('en');
    });
  });
});
