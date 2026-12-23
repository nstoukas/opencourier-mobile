import React from 'react';
import { ActivityIndicator, FlatList } from 'react-native';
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
  AccountChange,
  fetchAccountChanges,
} from '@app/services/account/accountApi';
import { AccountChanges, accountChangeLine } from './AccountChanges';

jest.mock('@app/services/account/accountApi', () => ({
  fetchAccountChanges: jest.fn(),
}));

const mockFetch = fetchAccountChanges as jest.Mock;
const t = (key: string, options?: Record<string, unknown>) =>
  i18n.t(key, options) as string;

const change = (overrides: Partial<AccountChange>): AccountChange => ({
  id: 'change-1',
  kind: 'FIELD_EDITED',
  field: null,
  oldValue: null,
  newValue: null,
  reason: null,
  by: 'the co-op',
  createdAt: '2026-11-21T10:00:00.000Z',
  ...overrides,
});

// Spec 0051 (AC-7): Settings, "Changes by the co-op": the rider's own account record. What changed,
// when, and by whom as "the co-op" (or "you"), never an admin's name.
describe('AccountChanges (spec 0051, AC-7)', () => {
  describe('accountChangeLine: one change in words', () => {
    it('a deactivation by the co-op', () => {
      expect(accountChangeLine(change({ kind: 'DEACTIVATED' }), t)).toBe(
        'Your account was deactivated by the co-op',
      );
    });

    it('a reactivation by the co-op', () => {
      expect(accountChangeLine(change({ kind: 'REACTIVATED' }), t)).toBe(
        'Your account was reactivated by the co-op',
      );
    });

    it('a password set by the co-op', () => {
      expect(accountChangeLine(change({ kind: 'PASSWORD_CHANGED' }), t)).toBe(
        'Your password was changed by the co-op',
      );
    });

    it("the rider's own password change is by you", () => {
      expect(
        accountChangeLine(change({ kind: 'PASSWORD_CHANGED', by: 'you' }), t),
      ).toBe('Your password was changed by you');
    });

    it.each([
      ['firstName', 'First name'],
      ['lastName', 'Last name'],
      ['phoneNumber', 'Phone'],
      ['email', 'Login email'],
      ['emergencyContactName', 'Emergency contact name'],
      ['emergencyContactPhone', 'Emergency contact phone'],
      ['deliverySetting', 'Offers'],
    ])(
      'an edit of %s names the field as "%s", with no values in the sentence',
      (field, words) => {
        expect(
          accountChangeLine(
            change({
              kind: 'FIELD_EDITED',
              field,
              oldValue: 'before',
              newValue: 'after',
            }),
            t,
          ),
        ).toBe(`${words} changed by the co-op`);
      },
    );

    it('a field the app has no words for is shown as sent', () => {
      expect(
        accountChangeLine(
          change({ field: 'vehiclePlate', oldValue: 'A', newValue: 'B' }),
          t,
        ),
      ).toBe('vehiclePlate changed by the co-op');
    });

    // Spec 0050 (cross check 14), row 237: an admin downloaded the rider's monthly statement, month in words.
    it('a statement download by the co-op names the month in words and the format', () => {
      expect(
        accountChangeLine(
          change({
            kind: 'STATEMENT_DOWNLOADED',
            field: 'statement',
            newValue: '2026-10 PDF',
          }),
          t,
        ),
      ).toBe('The co-op downloaded your statement for October 2026 PDF');
    });

    it('a statement download never reads as an edited field ("statement changed by ...")', () => {
      const line = accountChangeLine(
        change({
          kind: 'STATEMENT_DOWNLOADED',
          field: 'statement',
          newValue: '2026-09 CSV',
        }),
        t,
      );

      expect(line).toContain('September 2026 CSV');
      expect(line).not.toContain('2026-09');
      expect(line).not.toContain('changed by');
      expect(line).not.toContain('→');
      expect(line).not.toContain('empty');
    });

    it('a statement download names the co-op, never the admin who did it', () => {
      const line = accountChangeLine(
        change({
          kind: 'STATEMENT_DOWNLOADED',
          field: 'statement',
          newValue: '2026-10 PDF',
          by: 'anna.admin@coop.gr' as AccountChange['by'],
        }),
        t,
      );

      expect(line).toContain('The co-op');
      expect(line).not.toContain('anna.admin@coop.gr');
    });

    it('whatever the kind, the actor is only ever "the co-op" or "you"', () => {
      for (const kind of [
        'DEACTIVATED',
        'REACTIVATED',
        'PASSWORD_CHANGED',
        'FIELD_EDITED',
      ]) {
        // A server that sent anything else for `by` (an admin's email, say) still reads "the co-op".
        const line = accountChangeLine(
          change({
            kind,
            field: 'firstName',
            by: 'anna.admin@coop.gr' as AccountChange['by'],
          }),
          t,
        );
        expect(line).toContain('by the co-op');
        expect(line).not.toContain('anna.admin@coop.gr');
      }
    });
  });

  describe('the screen', () => {
    let queryClient: QueryClient;
    const navigation: any = { goBack: jest.fn() };

    const renderScreen = () =>
      render(
        <QueryClientProvider client={queryClient}>
          <AccountChanges navigation={navigation} route={{} as any} />
        </QueryClientProvider>,
      );

    beforeEach(() => {
      jest.clearAllMocks();
      queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: 0 } },
      });
    });

    afterEach(async () => {
      cleanup();
      queryClient.clear();
      if (i18n.language !== 'en') {
        await act(async () => {
          await i18n.changeLanguage('en');
        });
      }
      setAppLocale('en');
    });

    it('is titled "Changes by the co-op"', async () => {
      mockFetch.mockResolvedValue([]);

      renderScreen();

      expect(screen.getByText('Changes by the co-op')).toBeTruthy();
      await screen.findByText('Nothing has changed on your account yet');
    });

    it('lists each change in the order the server gave (newest first), with its reason and when', async () => {
      mockFetch.mockResolvedValue([
        change({
          id: 'c3',
          kind: 'REACTIVATED',
          reason: 'Came back',
          createdAt: '2026-11-21T10:00:00.000Z',
        }),
        change({
          id: 'c2',
          kind: 'DEACTIVATED',
          reason: 'Left the co-op',
          createdAt: '2026-11-20T18:30:00.000Z',
        }),
        change({
          id: 'c1',
          kind: 'PASSWORD_CHANGED',
          by: 'you',
          createdAt: '2026-11-19T08:00:00.000Z',
        }),
      ]);

      renderScreen();

      await screen.findByTestId('account-change-c3');
      const lines = screen
        .getAllByTestId(/^account-change-/)
        .map(row => row.props.testID);
      expect(lines).toEqual([
        'account-change-c3',
        'account-change-c2',
        'account-change-c1',
      ]);
      expect(
        screen.getByText('Your account was reactivated by the co-op'),
      ).toBeTruthy();
      expect(
        screen.getByText('Your account was deactivated by the co-op'),
      ).toBeTruthy();
      expect(screen.getByText('Your password was changed by you')).toBeTruthy();
      expect(screen.getByText('Reason: Came back')).toBeTruthy();
      expect(screen.getByText('Reason: Left the co-op')).toBeTruthy();
      // The co-op's clock (Athens): 18:30 UTC on 20 November is 20:30 there.
      const row = within(screen.getByTestId('account-change-c2'));
      expect(row.getByText(/^20\/11/)).toBeTruthy();
      expect(row.getByText('20:30')).toBeTruthy();
      expect(screen.queryByText(/2026-11-20/)).toBeNull();
    });

    it('spec 0050: a statement download by the co-op is listed like any other change, with the month in words', async () => {
      mockFetch.mockResolvedValue([
        change({
          id: 's1',
          kind: 'STATEMENT_DOWNLOADED',
          field: 'statement',
          newValue: '2026-10 PDF',
        }),
      ]);

      renderScreen();

      expect(
        await screen.findByText(
          'The co-op downloaded your statement for October 2026 PDF',
        ),
      ).toBeTruthy();
      expect(screen.queryByText(/2026-10/)).toBeNull();
      expect(screen.queryByText(/Reason:/)).toBeNull();
    });

    it('in Greek, shows the day, clock and statement month on the co-op clock, never ISO (row 237)', async () => {
      setAppLocale('el');
      await act(async () => {
        await i18n.changeLanguage('el');
      });
      mockFetch.mockResolvedValue([
        change({
          id: 'g1',
          kind: 'STATEMENT_DOWNLOADED',
          field: 'statement',
          newValue: '2026-10 PDF',
          createdAt: '2026-11-20T18:30:00.000Z',
        }),
      ]);

      renderScreen();

      expect(await screen.findByText('20:30')).toBeTruthy();
      expect(screen.getByText(/^20\/11/)).toBeTruthy();
      expect(screen.getByText(/Οκτώβριος 2026 PDF/)).toBeTruthy();
      expect(screen.queryByText(/2026-11-20/)).toBeNull();
      expect(screen.queryByText(/2026-10/)).toBeNull();
    });

    it('a change with no reason shows no "Reason:" line', async () => {
      mockFetch.mockResolvedValue([
        change({ id: 'c1', kind: 'PASSWORD_CHANGED' }),
      ]);

      renderScreen();

      await screen.findByTestId('account-change-c1');
      expect(screen.queryByText(/^Reason:/)).toBeNull();
    });

    it('says "Nothing has changed on your account yet." for a rider with none', async () => {
      mockFetch.mockResolvedValue([]);

      renderScreen();

      expect(
        await screen.findByText('Nothing has changed on your account yet'),
      ).toBeTruthy();
    });

    it('says so in words when the changes cannot be loaded, not that there are none', async () => {
      mockFetch.mockRejectedValue(new Error('Network Error'));

      renderScreen();

      expect(await screen.findByText('The changes did not load')).toBeTruthy();
      expect(
        screen.queryByText('Nothing has changed on your account yet'),
      ).toBeNull();
    });

    it('shows no count of changes or deactivations (value 5)', async () => {
      mockFetch.mockResolvedValue([
        change({ id: 'c3', kind: 'DEACTIVATED', reason: 'Away' }),
        change({ id: 'c2', kind: 'REACTIVATED' }),
        change({ id: 'c1', kind: 'DEACTIVATED', reason: 'Left' }),
      ]);

      renderScreen();

      await screen.findByTestId('account-change-c3');
      const texts = screen
        .UNSAFE_getAllByType(require('react-native').Text)
        .map(node => [node.props.children].flat(Infinity).join(''));
      for (const text of texts) {
        expect(text).not.toMatch(/\b\d+\s+(changes?|deactivations?|times?)\b/i);
        expect(text).not.toMatch(/total/i);
      }
    });

    it('is read on each visit and never kept on the phone: asked again when the screen opens again', async () => {
      mockFetch.mockResolvedValue([]);

      const first = renderScreen();
      await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));
      first.unmount();
      renderScreen();

      await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
    });

    // Spec 0089 (AC-18): the day and time at the left, the old and new value or the reason in a box.
    const row = async (id: string) =>
      within(await screen.findByTestId(`account-change-${id}`));
    const texts = (id: string) =>
      screen
        .getByTestId(`account-change-${id}`)
        .findAll(node => (node.type as unknown) === 'Text')
        .map(node => [node.props.children].flat().join(''));

    it('shows the year only when it is not this year, on the co-op clock', async () => {
      jest.useFakeTimers({ now: new Date('2026-12-23T12:00:00Z') });
      mockFetch.mockResolvedValue([
        change({
          id: 'now',
          kind: 'REACTIVATED',
          createdAt: '2026-12-20T10:00:00Z',
        }),
        // 23:30 UTC on New Year's Eve is already 2026 in Athens.
        change({
          id: 'edge',
          kind: 'REACTIVATED',
          createdAt: '2025-12-31T23:30:00Z',
        }),
        change({
          id: 'old',
          kind: 'DEACTIVATED',
          createdAt: '2025-12-20T10:00:00Z',
        }),
      ]);
      renderScreen();

      await row('now');
      expect(texts('now').slice(0, 2)).toEqual(['20/12', '12:00']);
      expect(texts('edge').slice(0, 2)).toEqual(['01/01', '01:30']);
      expect(texts('old').slice(0, 2)).toEqual(['20/12/2025', '12:00']);
      jest.useRealTimers();
    });

    it('puts the old and new value in the box, and the reason under them', async () => {
      mockFetch.mockResolvedValue([
        change({
          id: 'both',
          field: 'phoneNumber',
          oldValue: '+306900000000',
          newValue: '+306911111111',
          reason: 'New number',
        }),
        change({
          id: 'empty',
          field: 'emergencyContactName',
          oldValue: null,
          newValue: 'Maria',
        }),
        change({ id: 'why', kind: 'DEACTIVATED', reason: 'Left' }),
      ]);
      renderScreen();

      expect(
        (await row('both')).getByText(
          '+306900000000 → +306911111111\nReason: New number',
        ),
      ).toBeTruthy();
      expect((await row('empty')).getByText('empty → Maria')).toBeTruthy();
      expect((await row('why')).getByText('Reason: Left')).toBeTruthy();
      expect(screen.queryByText(/null/)).toBeNull();
    });

    it('draws a statement, an erased value and a kind it does not know with no old and new', async () => {
      mockFetch.mockResolvedValue([
        change({
          id: 'st',
          kind: 'STATEMENT_DOWNLOADED',
          field: 'statement',
          newValue: '2026-10 PDF',
        }),
        change({ id: 'er', field: 'emergencyContactPhone' }),
        change({ id: 'un', kind: 'SOMETHING_NEW' }),
      ]);
      renderScreen();

      await row('un');
      // Day, time and the sentence: no fourth text, so no box.
      expect(texts('st')).toHaveLength(3);
      expect(texts('er')).toHaveLength(3);
      expect(texts('un')).toHaveLength(3);
      expect(texts('er')[2]).toBe(
        'Emergency contact phone changed by the co-op (erased)',
      );
      expect(texts('un')[2]).toBe(' changed by the co-op');
      expect(screen.queryByText(/→/)).toBeNull();
    });

    it('draws loading, nothing and did not load apart, and Try again reads again', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Network Error'));
      renderScreen();
      expect(screen.UNSAFE_getByType(ActivityIndicator)).toBeTruthy();
      expect(
        screen.queryByText('Nothing has changed on your account yet'),
      ).toBeNull();

      await screen.findByText('The changes did not load');
      mockFetch.mockResolvedValue([]);
      fireEvent.press(screen.getByText('Try again'));

      await screen.findByText('Nothing has changed on your account yet');
      expect(screen.queryByText('The changes did not load')).toBeNull();
    });

    it('pulling down reads it again', async () => {
      mockFetch.mockResolvedValue([]);
      renderScreen();
      await screen.findByText('Nothing has changed on your account yet');

      await act(async () => {
        screen
          .UNSAFE_getByType(FlatList)
          .props.refreshControl.props.onRefresh();
      });

      expect(mockFetch).toHaveBeenCalledTimes(2);
    });
  });
});
