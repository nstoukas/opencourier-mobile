import React from 'react';
import { ActivityIndicator, RefreshControl, StyleSheet } from 'react-native';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18n from '@app/localization/i18n';
import { setAppLocale } from '@app/utilities/locale';
import {
  fetchStatementAmounts,
  fetchStatementMonths,
  openStatement,
} from '@app/services/statements/statementsApi';
import { color } from '@app/styles/theme';
import { Statements } from './Statements';

// Specs 0050 (row 76; AC-6, AC-8) and 0090 (AC-11, AC-12): Monthly statements, a screen of its own. The
// months the server offers, each with PDF and CSV, and a line saying it is not an invoice.

jest.mock('@app/services/statements/statementsApi', () => ({
  isNoAppForFile: jest.requireActual('@app/services/statements/statementsApi')
    .isNoAppForFile,
  fetchStatementAmounts: jest.fn(),
  fetchStatementMonths: jest.fn(),
  openStatement: jest.fn(),
}));

const mockMonths = fetchStatementMonths as jest.Mock;
const mockAmounts = fetchStatementAmounts as jest.Mock;
const mockOpen = openStatement as jest.Mock;

// Row 352: amounts by month, as fetchStatementAmounts gives them.
const AMOUNTS = {
  '2026-10': { amountCents: 84210, currencyCode: 'EUR' },
  '2026-09': { amountCents: 999, currencyCode: 'EUR' },
};
const NOTE = 'A record of your work, not an invoice.';
const FAILED = 'The statement did not open';
const NONE = 'No statement yet';
const NONE_LINE = 'The first comes after your first full month.';
const LOAD_FAILED = 'Your statements did not load';

// A promise the test settles by hand, to hold a download half way.
const pending = () => {
  let resolve: (result: string) => void = () => undefined;
  let reject: (error: Error) => void = () => undefined;
  const promise = new Promise<string>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
};

describe('Statements screen (specs 0050 and 0090)', () => {
  let queryClient: QueryClient;

  const navigation: any = { goBack: jest.fn(), navigate: jest.fn() };
  const renderSection = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <Statements navigation={navigation} {...({} as any)} />
      </QueryClientProvider>,
    );

  beforeEach(() => {
    jest.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    mockMonths.mockResolvedValue(['2026-10', '2026-09']);
    mockAmounts.mockResolvedValue({});
    mockOpen.mockResolvedValue('opened');
  });

  afterEach(async () => {
    // Taken down first, so putting the language back updates nothing that is still on screen.
    cleanup();
    queryClient.clear();
    if (i18n.language !== 'en') {
      await i18n.changeLanguage('en');
    }
    setAppLocale('en');
  });

  it('is titled "Monthly statements", says it is a record and not an invoice, and has Back', async () => {
    renderSection();

    expect(
      screen.getByRole('header', { name: 'Monthly statements' }),
    ).toBeTruthy();
    await screen.findByTestId('statement-2026-10');
    expect(screen.getByText(NOTE)).toBeTruthy();
    fireEvent.press(screen.getByTestId('screen-back'));
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('in Greek reads «Μηνιαίες εκκαθαρίσεις» and «Αρχείο της εργασίας σας, όχι τιμολόγιο.»', async () => {
    setAppLocale('el');
    await act(async () => {
      await i18n.changeLanguage('el');
    });
    renderSection();

    await screen.findByTestId('statement-2026-10');
    expect(screen.getByText('Μηνιαίες εκκαθαρίσεις')).toBeTruthy();
    expect(
      screen.getByText('Αρχείο της εργασίας σας, όχι τιμολόγιο.'),
    ).toBeTruthy();
  });

  it('the button that downloads says busy to a screen reader, and only it (AC-11)', async () => {
    mockOpen.mockReturnValue(new Promise(() => undefined));
    renderSection();

    const pdf = 'Statement, October 2026, PDF';
    const csv = 'Statement, October 2026, CSV';
    await screen.findByLabelText(pdf);
    const busy = (label: string) =>
      screen.getByLabelText(label).props.accessibilityState?.busy;
    expect(busy(pdf)).toBeFalsy();
    fireEvent.press(screen.getByLabelText(pdf));

    await waitFor(() => expect(busy(pdf)).toBe(true));
    expect(busy(csv)).toBeFalsy();
  });

  it('PDF and CSV are at least 48 high (AC-11)', async () => {
    renderSection();

    await screen.findByTestId('statement-2026-10');
    for (const format of ['PDF', 'CSV']) {
      const button = screen.getByLabelText(
        `Statement, October 2026, ${format}`,
      );
      const flat = StyleSheet.flatten(button.props.style);
      expect(flat.minHeight ?? flat.height).toBeGreaterThanOrEqual(48);
    }
  });

  it('lists every month the server offers, in its order, each with a PDF and a CSV button', async () => {
    renderSection();

    await screen.findByTestId('statement-2026-10');
    const rows = screen.getAllByTestId(/^statement-\d{4}-\d{2}$/);
    expect(rows.map(row => row.props.testID)).toEqual([
      'statement-2026-10',
      'statement-2026-09',
    ]);
    // Row 237: months in words, never raw "2026-10".
    expect(screen.getByText('October 2026')).toBeTruthy();
    expect(screen.getByText('September 2026')).toBeTruthy();
    expect(screen.queryByText('2026-10')).toBeNull();
    expect(screen.queryByText('2026-09')).toBeNull();
    for (const month of ['October 2026', 'September 2026']) {
      expect(screen.getByLabelText(`Statement, ${month}, PDF`)).toBeTruthy();
      expect(screen.getByLabelText(`Statement, ${month}, CSV`)).toBeTruthy();
    }
    expect(screen.getAllByText('PDF')).toHaveLength(2);
    expect(screen.getAllByText('CSV')).toHaveLength(2);
  });

  it('each button is named for a screen reader: the format and the month', async () => {
    renderSection();

    await screen.findByTestId('statement-2026-10');
    expect(screen.getByLabelText('Statement, October 2026, PDF')).toBeTruthy();
    expect(
      screen.getByLabelText('Statement, September 2026, CSV'),
    ).toBeTruthy();
  });

  it('shows Greek month names when the app is in Greek, never raw "2026-10" (row 237)', async () => {
    setAppLocale('el');
    await act(async () => {
      await i18n.changeLanguage('el');
    });
    renderSection();

    await screen.findByTestId('statement-2026-10');
    expect(screen.getByText('Οκτώβριος 2026')).toBeTruthy();
    expect(screen.getByText('Σεπτέμβριος 2026')).toBeTruthy();
    expect(screen.queryByText('2026-10')).toBeNull();
    expect(screen.queryByText('2026-09')).toBeNull();
  });

  it('offers only what the server sent: the app works out no month itself', async () => {
    mockMonths.mockResolvedValue(['2026-07']);

    renderSection();

    await screen.findByTestId('statement-2026-07');
    expect(screen.getAllByTestId(/^statement-\d{4}-\d{2}$/)).toHaveLength(1);
  });

  it('a rider with no complete month yet reads when the first statement comes', async () => {
    mockMonths.mockResolvedValue([]);

    renderSection();

    expect(await screen.findByText(NONE)).toBeTruthy();
    expect(screen.getByText(NONE_LINE)).toBeTruthy();
    expect(screen.queryByText('PDF')).toBeNull();
  });

  it('while the months are loading shows the grey blocks, said as "Loading", and claims nothing', () => {
    mockMonths.mockReturnValue(new Promise(() => undefined));

    renderSection();

    expect(screen.getByLabelText('Loading')).toBeTruthy();
    expect(screen.queryByText(NONE)).toBeNull();
    expect(screen.queryByText(LOAD_FAILED)).toBeNull();
    expect(screen.getByText('Monthly statements')).toBeTruthy();
  });

  it('says so when the months cannot be loaded, not that there are none, and Try again asks again', async () => {
    mockMonths.mockRejectedValueOnce(new Error('Network Error'));

    renderSection();

    expect(await screen.findByText(LOAD_FAILED)).toBeTruthy();
    expect(screen.queryByText(NONE)).toBeNull();

    fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findByTestId('statement-2026-10')).toBeTruthy();
    expect(screen.queryByText(LOAD_FAILED)).toBeNull();
    expect(mockMonths).toHaveBeenCalledTimes(2);
  });

  it('a read that fails with a list already there keeps the list (AC-12)', async () => {
    renderSection();
    await screen.findByTestId('statement-2026-10');
    mockMonths.mockRejectedValue(new Error('Network Error'));

    await act(async () => {
      screen.UNSAFE_getByType(RefreshControl).props.onRefresh();
    });

    await waitFor(() => expect(mockMonths).toHaveBeenCalledTimes(2));
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 20));
    });
    expect(screen.getByTestId('statement-2026-10')).toBeTruthy();
    expect(screen.queryByText(LOAD_FAILED)).toBeNull();
  });

  it('tapping PDF opens that month as a PDF; tapping CSV opens it as a CSV', async () => {
    renderSection();

    fireEvent.press(
      await screen.findByLabelText('Statement, September 2026, PDF'),
    );
    await waitFor(() => expect(mockOpen).toHaveBeenCalledTimes(1));
    expect(mockOpen).toHaveBeenLastCalledWith(
      '2026-09',
      'pdf',
      'en',
      expect.any(Function),
    );

    await waitFor(() =>
      expect(
        screen.getByLabelText('Statement, October 2026, CSV').props
          .accessibilityState?.disabled,
      ).toBeFalsy(),
    );
    fireEvent.press(screen.getByLabelText('Statement, October 2026, CSV'));
    await waitFor(() => expect(mockOpen).toHaveBeenCalledTimes(2));
    expect(mockOpen).toHaveBeenLastCalledWith(
      '2026-10',
      'csv',
      'en',
      expect.any(Function),
    );
  });

  it('AC-6: an app in Greek asks for the Greek statement', async () => {
    await act(async () => {
      await i18n.changeLanguage('el');
    });
    renderSection();

    fireEvent.press((await screen.findAllByLabelText(/PDF/))[0]);

    await waitFor(() =>
      expect(mockOpen).toHaveBeenCalledWith(
        '2026-10',
        'pdf',
        'el',
        expect.any(Function),
      ),
    );
  });

  it('AC-6: a Greek locale with a region (el-GR) still asks for Greek', async () => {
    await act(async () => {
      await i18n.changeLanguage('el-GR');
    });
    renderSection();

    fireEvent.press((await screen.findAllByLabelText(/CSV/))[0]);

    await waitFor(() =>
      expect(mockOpen).toHaveBeenCalledWith(
        '2026-10',
        'csv',
        'el',
        expect.any(Function),
      ),
    );
  });

  it('AC-6: an app in English asks for the English statement', async () => {
    renderSection();

    fireEvent.press(
      await screen.findByLabelText('Statement, October 2026, PDF'),
    );

    await waitFor(() =>
      expect(mockOpen).toHaveBeenCalledWith(
        '2026-10',
        'pdf',
        'en',
        expect.any(Function),
      ),
    );
  });

  // The label a screen reader hears, and whether that button is off.
  const off = (label: string) =>
    screen.getByLabelText(label).props.accessibilityState?.disabled === true;
  const BUTTONS = [
    'Statement, October 2026, PDF',
    'Statement, October 2026, CSV',
    'Statement, September 2026, PDF',
    'Statement, September 2026, CSV',
  ];

  it('while one download runs the tapped button spins and every button is off', async () => {
    const download = pending();
    mockOpen.mockReturnValue(download.promise);
    renderSection();

    fireEvent.press(await screen.findByLabelText(BUTTONS[0]));

    await waitFor(() =>
      expect(screen.UNSAFE_getAllByType(ActivityIndicator)).toHaveLength(1),
    );
    // The spinner is in the tapped button, whose own word is gone; the other three keep theirs.
    expect(
      within(screen.getByLabelText(BUTTONS[0])).UNSAFE_getByType(
        ActivityIndicator,
      ),
    ).toBeTruthy();
    expect(screen.getAllByText('PDF')).toHaveLength(1);
    expect(screen.getAllByText('CSV')).toHaveLength(2);
    expect(BUTTONS.map(off)).toEqual([true, true, true, true]);
    BUTTONS.forEach(label => fireEvent.press(screen.getByLabelText(label)));
    expect(mockOpen).toHaveBeenCalledTimes(1);

    await act(async () => {
      download.resolve('opened');
      await download.promise;
    });

    await waitFor(() =>
      expect(screen.UNSAFE_queryByType(ActivityIndicator)).toBeNull(),
    );
    expect(BUTTONS.map(off)).toEqual([false, false, false, false]);
    fireEvent.press(screen.getByLabelText(BUTTONS[3]));
    await waitFor(() => expect(mockOpen).toHaveBeenCalledTimes(2));
  });

  it('a download that fails says so in a box, keeps the list, and the next tap takes the box away', async () => {
    mockOpen.mockRejectedValueOnce(
      new Error('Statement download answered 500'),
    );
    renderSection();

    expect(screen.queryByText(FAILED)).toBeNull();
    fireEvent.press(await screen.findByLabelText(BUTTONS[0]));

    const box = await screen.findByTestId('statement-failed');
    expect(within(box).getByText(FAILED)).toBeTruthy();
    expect(within(box).getByText('Try again.')).toBeTruthy();
    // The words are red (AC-12).
    expect(
      StyleSheet.flatten(within(box).getByText(FAILED).props.style).color,
    ).toBe(color.destructive);
    expect(screen.getByTestId('statement-2026-10')).toBeTruthy();
    expect(off(BUTTONS[0])).toBe(false);

    fireEvent.press(screen.getByLabelText(BUTTONS[0]));
    await waitFor(() => expect(mockOpen).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText(FAILED)).toBeNull());
  });

  // Row 380: a file no app opens is named; `ENOAPP` is react-native-blob-util's code for it.
  it.each([
    ['en', 'PDF', 'Statement, October 2026, PDF'],
    ['en', 'CSV', 'Statement, October 2026, CSV'],
  ])(
    'in %s, a %s no app opens is named, with no "Try again"',
    async (_language, format, button) => {
      mockOpen.mockRejectedValueOnce(
        Object.assign(new Error('No app'), { code: 'ENOAPP' }),
      );
      renderSection();

      fireEvent.press(await screen.findByLabelText(button));

      const box = await screen.findByTestId('statement-failed');
      expect(
        within(box).getByText(`No app on this phone opens ${format} files`),
      ).toBeTruthy();
      expect(within(box).queryByText('Try again.')).toBeNull();
    },
  );

  it('names a missing app in Greek too', () => {
    expect(
      i18n.t('translations:statements_no_app', { lng: 'el', format: 'CSV' }),
    ).toBe('Καμία εφαρμογή στο τηλέφωνο δεν ανοίγει αρχεία CSV');
  });

  it('a download that works shows no failure line', async () => {
    renderSection();

    fireEvent.press(
      await screen.findByLabelText('Statement, October 2026, CSV'),
    );

    await waitFor(() => expect(mockOpen).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(FAILED)).toBeNull();
  });

  it('is read on each visit and never kept: asked again when the screen opens again', async () => {
    const first = renderSection();
    await screen.findByTestId('statement-2026-10');
    first.unmount();

    renderSection();
    await screen.findByTestId('statement-2026-10');

    expect(mockMonths).toHaveBeenCalledTimes(2);
  });

  // Value 5, cross check 16. Since row 352 each month has its own amount, and nothing else is a figure.
  it('compares with nobody: no average, no rank, no other riders (value 5)', async () => {
    mockAmounts.mockResolvedValue(AMOUNTS);
    renderSection();

    await screen.findByText('€842.10');
    const text = screen
      .getAllByText(/.*/s)
      .map(node => [node.props.children].flat().join(''))
      .join(' ');
    expect(text).not.toMatch(/average|other riders|rank/i);
    expect(screen.getAllByText(/€/)).toHaveLength(2);
  });

  describe('an amount per month (row 352)', () => {
    const inRow = (month: string) =>
      within(screen.getByTestId(`statement-${month}`));
    // Every amount on the screen holds the euro sign.
    const noAmount = (month: string) =>
      expect(inRow(month).queryByText(/€/)).toBeNull();
    // Both buttons still open their month.
    const filesWork = async () => {
      fireEvent.press(screen.getByLabelText('Statement, October 2026, PDF'));
      await waitFor(() => expect(mockOpen).toHaveBeenCalledTimes(1));
      await waitFor(() =>
        expect(
          screen.getByLabelText('Statement, September 2026, CSV').props
            .accessibilityState?.disabled,
        ).toBeFalsy(),
      );
      fireEvent.press(screen.getByLabelText('Statement, September 2026, CSV'));
      await waitFor(() => expect(mockOpen).toHaveBeenCalledTimes(2));
      expect(mockOpen.mock.calls.map(call => call.slice(0, 2))).toEqual([
        ['2026-10', 'pdf'],
        ['2026-09', 'csv'],
      ]);
      expect(screen.queryByText(FAILED)).toBeNull();
    };

    it('each month shows its own amount, and a month with no work shows €0.00', async () => {
      mockMonths.mockResolvedValue(['2026-10', '2026-09', '2026-08']);
      mockAmounts.mockResolvedValue({
        ...AMOUNTS,
        '2026-08': { amountCents: 0, currencyCode: 'EUR' },
      });
      renderSection();

      await screen.findByText('€842.10');
      expect(inRow('2026-10').getByText('€842.10')).toBeTruthy();
      expect(inRow('2026-09').getByText('€9.99')).toBeTruthy();
      expect(inRow('2026-08').getByText('€0.00')).toBeTruthy();
    });

    it('in Greek the amount is written the Greek way', async () => {
      setAppLocale('el');
      await act(async () => {
        await i18n.changeLanguage('el');
      });
      mockAmounts.mockResolvedValue(AMOUNTS);
      renderSection();

      expect(await screen.findByText(/^842,10\s€$/)).toBeTruthy();
    });

    it('a month the server left out shows no amount, never 0, beside one that has it', async () => {
      mockAmounts.mockResolvedValue({ '2026-10': AMOUNTS['2026-10'] });
      renderSection();

      await screen.findByText('€842.10');
      expect(inRow('2026-09').getByText('September 2026')).toBeTruthy();
      noAmount('2026-09');
      await filesWork();
    });

    it.each([
      ['are still loading', () => new Promise(() => undefined)],
      ['fail', () => Promise.reject(new Error('Network Error'))],
    ])(
      'while the amounts %s, the list and its files work, with no amount and no error',
      async (_what, answer) => {
        mockAmounts.mockImplementation(answer);
        renderSection();

        await screen.findByTestId('statement-2026-10');
        await act(async () => {
          await new Promise(resolve => setTimeout(resolve, 20));
        });
        expect(mockAmounts).toHaveBeenCalledTimes(1);
        noAmount('2026-10');
        noAmount('2026-09');
        expect(screen.queryByText(LOAD_FAILED)).toBeNull();
        await filesWork();
      },
    );
  });

  // Spec 0082 (AC-7, row 306): PDF and CSV outline buttons take a 2 px input (#8f8d88) edge.
  it('renders every month PDF and CSV button with a 2 px input (#8f8d88) edge (spec 0082, AC-7)', async () => {
    renderSection();

    await screen.findByTestId('statement-2026-10');
    for (const month of ['2026-10', '2026-09']) {
      for (const format of ['pdf', 'csv']) {
        const button = screen.getByLabelText(
          `Statement, ${
            month === '2026-10' ? 'October' : 'September'
          } 2026, ${format.toUpperCase()}`,
        );
        const flatStyle = StyleSheet.flatten(button.props.style);
        expect(flatStyle.borderWidth).toBe(2);
        expect(flatStyle.borderColor).toBe('#8f8d88');
      }
    }
  });
});
