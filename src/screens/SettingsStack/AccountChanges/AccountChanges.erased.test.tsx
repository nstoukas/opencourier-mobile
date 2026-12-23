import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18n from '@app/localization/i18n';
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
  field: 'emergencyContactPhone',
  oldValue: null,
  newValue: null,
  reason: null,
  by: 'the co-op',
  createdAt: '2026-11-21T10:00:00.000Z',
  ...overrides,
});

// Spec 0078 (AC-11), decision 46.63: when a rider leaves, the old and new values of their past emergency
// contact changes are erased. A rider who comes back still has the list, and a change whose two values are
// both gone reads "(erased)", never "empty → empty". An ordinary change, with a value on one side, is
// worded as before.
describe('AccountChanges: a change whose values were erased (spec 0078, AC-11, decision 46.63)', () => {
  afterEach(async () => {
    if (i18n.language !== 'en') {
      await act(async () => {
        await i18n.changeLanguage('en');
      });
    }
  });

  it('both values gone reads "(erased)", never "empty → empty"', () => {
    const line = accountChangeLine(change({}), t);
    expect(line).toBe('Emergency contact phone changed by the co-op (erased)');
    expect(line).not.toMatch(/empty/);
    expect(line).not.toMatch(/→/);
  });

  it('the same for the contact name, and for a change the rider made', () => {
    expect(
      accountChangeLine(
        change({ field: 'emergencyContactName', by: 'you' }),
        t,
      ),
    ).toBe('Emergency contact name changed by you (erased)');
  });

  it('in Greek reads «(διαγράφηκε)», never «κενό → κενό»', async () => {
    await act(async () => {
      await i18n.changeLanguage('el');
    });
    const line = accountChangeLine(change({}), t);
    expect(line).toBe(
      'Αλλαγή «Τηλέφωνο επαφής έκτακτης ανάγκης» από τον συνεταιρισμό (διαγράφηκε)',
    );
    expect(line).not.toMatch(/κενό/);
  });

  it('an ordinary change with a value on one side is worded as before', () => {
    expect(
      accountChangeLine(
        change({ oldValue: null, newValue: '+306900000000' }),
        t,
      ),
    ).toBe('Emergency contact phone changed by the co-op');
    expect(
      accountChangeLine(
        change({ oldValue: '+306900000000', newValue: null }),
        t,
      ),
    ).toBe('Emergency contact phone changed by the co-op');
    expect(
      accountChangeLine(
        change({ oldValue: '+306900000000', newValue: '+306911111111' }),
        t,
      ),
    ).toBe('Emergency contact phone changed by the co-op');
  });

  // Review fix (ea9d76a): only a change of a named field can have been erased. A kind this app does not know,
  // with no field and no values, reads the ordinary line and never claims an erase that did not happen.
  it('a kind the app does not know, with no field and both values null, never claims "(erased)"', () => {
    const line = accountChangeLine(
      change({ kind: 'SOMETHING_NEW', field: null }),
      t,
    );
    expect(line).not.toMatch(/erased/);
    expect(line).toBe(
      t('translations:account_change_field', {
        field: '',
        by: 'the co-op',
        from: 'empty',
        to: 'empty',
      }),
    );
  });

  it('the same kind with a named field and both values null still reads "(erased)"', () => {
    expect(
      accountChangeLine(
        change({ kind: 'SOMETHING_NEW', field: 'emergencyContactPhone' }),
        t,
      ),
    ).toBe('Emergency contact phone changed by the co-op (erased)');
  });

  it('the screen lists an erased change as "(erased)" beside an ordinary one', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    mockFetch.mockResolvedValue([
      change({ id: 'c2', field: 'emergencyContactName' }),
      change({ id: 'c1', field: 'phoneNumber', oldValue: '1', newValue: '2' }),
    ]);

    render(
      <QueryClientProvider client={queryClient}>
        <AccountChanges
          navigation={{ goBack: jest.fn() } as any}
          route={{} as any}
        />
      </QueryClientProvider>,
    );

    expect(
      await screen.findByText(
        'Emergency contact name changed by the co-op (erased)',
      ),
    ).toBeTruthy();
    expect(screen.getByText('Phone changed by the co-op')).toBeTruthy();
    expect(screen.getByText('1 → 2')).toBeTruthy();
    // The erased one has no box at all.
    expect(screen.queryAllByText(/→/)).toHaveLength(1);
    expect(screen.queryByText(/empty/)).toBeNull();

    cleanup();
    queryClient.clear();
  });
});
