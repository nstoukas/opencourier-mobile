import React from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import {
  act,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { setAppLocale } from '@app/utilities/locale';
import type { MyShiftBooking } from '@app/services/shifts/shiftsApi';
import { color } from '@app/styles/theme';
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

  // Spec 0111 (AC-11, AC-21): a rider's own booking on a date the co-op closed.
  describe('closed dates (spec 0111)', () => {
    // 5 minutes before the 17:00 UTC (19:00 Athens) start, well past the usual 05:00 UTC drop notice.
    const JUST_BEFORE_START = '2026-11-06T16:55:00.000Z';
    const AT_START = '2026-11-06T17:00:00.000Z';
    const AFTER_START = '2026-11-06T17:30:00.000Z';

    const closedBooking = (
      over: Partial<MyShiftBooking> = {},
    ): Partial<MyShiftBooking> => ({
      dateClosed: true,
      dateNote: 'Christmas — co-op closed',
      // The server sets dropUntil equal to startsAt on a closed date.
      dropUntil: '2026-11-06T17:00:00.000Z',
      dropUntilText: '19:00 today',
      ...over,
    });

    afterEach(async () => {
      jest.useRealTimers();
      setAppLocale('en');
      if (i18n.language !== 'en') {
        await act(async () => {
          await i18n.changeLanguage('en');
        });
      }
    });

    it.each([
      ['en', 'Closed', /You can drop it until 19:00 today\./],
      [
        'el',
        'Κλειστή',
        /Μπορείτε να αποδεσμευτείτε από αυτήν έως τις 19:00 σήμερα\./,
      ],
    ])(
      'in %s: shows "%s", the note as typed, quiet tag, and Drop until start even past usual notice',
      async (language, closedWord, dropLine) => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date(JUST_BEFORE_START));
        await act(async () => {
          await i18n.changeLanguage(language);
        });
        setAppLocale(language as 'en' | 'el');

        show({ now: Date.parse(JUST_BEFORE_START) }, closedBooking());

        const tag = screen.getByText(closedWord);
        expect(tag).toBeTruthy();
        expect(screen.queryByText('Booked')).toBeNull();
        expect(screen.queryByText('Κρατημένη')).toBeNull();
        // Note is rendered verbatim, never translated (AC-11).
        expect(screen.getByText('Christmas — co-op closed')).toBeTruthy();
        expect(screen.getByText(dropLine)).toBeTruthy();

        const tagStyle = StyleSheet.flatten(tag.props.style);
        expect(tagStyle.backgroundColor).toBe(color.secondary);
        expect(tagStyle.borderColor).toBe(color.secondary);
        expect(tagStyle.backgroundColor).not.toBe(color['success-soft']);

        // Drop is the only button: no Offer swap and no Withdraw swap.
        const buttons = screen.getAllByRole('button');
        expect(buttons).toHaveLength(1);
        fireEvent.press(buttons[0]);
        expect(onAsk).toHaveBeenCalledWith('drop');
      },
    );

    it('hides swap offer words and withdraw button when a swap was offered before the close, and restores them on reopen', () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date(JUST_BEFORE_START));

      const offeredClosed = booking(closedBooking(OFFERED));
      const { rerender } = render(
        <MyShift
          booking={offeredClosed}
          now={Date.parse(JUST_BEFORE_START)}
          busy={false}
          asked={null}
          onAsk={onAsk}
        />,
      );

      expect(screen.getByText('Closed')).toBeTruthy();
      expect(screen.getByText('Christmas — co-op closed')).toBeTruthy();
      expect(
        screen.queryByText('Offered as a swap. Another rider can take it.'),
      ).toBeNull();
      expect(screen.queryByText('Booked')).toBeNull();
      expect(titles()).toEqual([`Drop, ${NAME}`]);

      // Date reopens (before drop notice in this reopen check): the stored swap offer shows again.
      rerender(
        <MyShift
          booking={booking({
            ...OFFERED,
            dateClosed: false,
            dateNote: null,
          })}
          now={BEFORE}
          busy={false}
          asked={null}
          onAsk={onAsk}
        />,
      );

      expect(
        screen.getByText('Offered as a swap. Another rider can take it.'),
      ).toBeTruthy();
      expect(screen.queryByText('Closed')).toBeNull();
      expect(screen.queryByText('Christmas — co-op closed')).toBeNull();
      expect(titles()).toEqual([`Drop, ${NAME}`, `Withdraw swap, ${NAME}`]);
    });

    it.each([
      ['at the start', AT_START, {}],
      ['after the start', AFTER_START, {}],
      ['after the start with an earlier swap offer', AFTER_START, OFFERED],
    ])(
      '%s on a closed date: shows Closed and the note, with no Drop and no buttons',
      (_label, atIso, extra) => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date(atIso));

        show({ now: Date.parse(atIso) }, closedBooking(extra));

        expect(screen.getByText('Closed')).toBeTruthy();
        expect(screen.getByText('Christmas — co-op closed')).toBeTruthy();
        expect(screen.queryByRole('button')).toBeNull();
        expect(screen.queryByText(/You can drop it until/)).toBeNull();
        expect(screen.queryByText(/Offered as a swap/)).toBeNull();
      },
    );

    it('closed date with no note still shows Closed and Drop without extra text', () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date(JUST_BEFORE_START));

      show(
        { now: Date.parse(JUST_BEFORE_START) },
        closedBooking({ dateNote: null }),
      );

      expect(screen.getByText('Closed')).toBeTruthy();
      expect(titles()).toEqual([`Drop, ${NAME}`]);
    });

    it('old data with dateClosed and dateNote omitted reads as open Booked with green tag', () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date(BEFORE));

      show({ now: BEFORE });

      const tag = screen.getByText('Booked');
      expect(tag).toBeTruthy();
      expect(screen.queryByText('Closed')).toBeNull();
      const tagStyle = StyleSheet.flatten(tag.props.style);
      expect(tagStyle.backgroundColor).toBe(color['success-soft']);
      expect(titles()).toEqual([`Drop, ${NAME}`, `Offer swap, ${NAME}`]);
    });
  });

  // Spec 0111 (AC-11): a note on an open date also shows on the rider's own shift card.
  describe('notes on open shifts (spec 0111, AC-11)', () => {
    // Collects every rendered Text node on this card so tests can verify no blank line is added.
    const cardTexts = () =>
      within(screen.getByTestId('my-shift-mine-1'))
        .UNSAFE_getAllByType(Text)
        .map(node =>
          Array.isArray(node.props.children)
            ? node.props.children.join('')
            : String(node.props.children ?? ''),
        );

    afterEach(async () => {
      setAppLocale('en');
      if (i18n.language !== 'en') {
        await act(async () => {
          await i18n.changeLanguage('en');
        });
      }
    });

    it.each([
      ['en', 'Booked'],
      ['el', 'Κρατημένη'],
    ])(
      'in %s: shows the note verbatim on an open booked shift, keeping the drop deadline',
      async (language, bookedWord) => {
        await act(async () => {
          await i18n.changeLanguage(language);
        });
        setAppLocale(language as 'en' | 'el');

        show(
          {},
          { dateClosed: false, dateNote: 'Busy evening — rain forecast' },
        );

        expect(screen.getByText(bookedWord)).toBeTruthy();
        // The note is shown as typed, never translated.
        expect(screen.getByText('Busy evening — rain forecast')).toBeTruthy();
        expect(
          screen.getByText(
            language === 'en'
              ? /You can drop it until .*07:00/
              : /Μπορείτε να αποδεσμευτείτε από αυτήν έως .*07:00/,
          ),
        ).toBeTruthy();
      },
    );

    it('shows the note on an open shift offered as a swap, without showing the drop deadline', () => {
      show(
        {},
        {
          ...OFFERED,
          dateClosed: false,
          dateNote: 'Extra cover needed',
        },
      );

      expect(
        screen.getByText('Offered as a swap. Another rider can take it.'),
      ).toBeTruthy();
      expect(screen.getByText('Extra cover needed')).toBeTruthy();
      expect(screen.queryByText('Booked')).toBeNull();
      expect(screen.queryByText(/You can drop it until/)).toBeNull();
      expect(titles()).toEqual([`Drop, ${NAME}`, `Withdraw swap, ${NAME}`]);
    });

    it('shows the note on an open booked shift when dateClosed is omitted by an older field shape', () => {
      show({}, { dateNote: 'Use the side entrance' });

      expect(screen.getByText('Booked')).toBeTruthy();
      expect(screen.getByText('Use the side entrance')).toBeTruthy();
      expect(screen.getByText(/You can drop it until .*07:00/)).toBeTruthy();
    });

    it.each([
      ['booked with null note', { dateClosed: false, dateNote: null }, 5],
      ['booked with empty note', { dateClosed: false, dateNote: '' }, 5],
      ['booked from an older server without dateNote', {}, 5],
      [
        'offered as a swap with null note',
        { ...OFFERED, dateClosed: false, dateNote: null },
        4,
      ],
      [
        'offered as a swap from an older server without dateNote',
        { ...OFFERED },
        4,
      ],
      [
        'closed with null note',
        {
          dateClosed: true,
          dateNote: null,
          dropUntil: '2026-11-06T17:00:00.000Z',
        },
        4,
      ],
    ])('renders no empty line when %s', (_label, over, expectedTextCount) => {
      show({}, over);

      const texts = cardTexts();
      expect(texts).toHaveLength(expectedTextCount);
      for (const text of texts) {
        expect(text.trim().length).toBeGreaterThan(0);
      }
    });

    it('still shows the note after the drop deadline, without the drop deadline line', () => {
      show(
        { now: Date.parse('2026-11-06T05:00:01.000Z') },
        { dateClosed: false, dateNote: 'Busy evening' },
      );

      expect(screen.getByText('Booked')).toBeTruthy();
      expect(screen.getByText('Busy evening')).toBeTruthy();
      expect(screen.queryByText(/You can drop it until/)).toBeNull();
      expect(titles()).toEqual([`Offer swap, ${NAME}`]);
    });
  });
});
