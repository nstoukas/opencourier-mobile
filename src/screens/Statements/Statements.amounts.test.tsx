import React from 'react';
import { cleanup, render, screen, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@app/localization/i18n';
import { client } from '@app/services/Client';
import { Statements } from './Statements';

// Row 352: the real statementsApi runs here and only the server is a stand in, so a strange answer is followed
// all the way to what the rider reads.
jest.mock('@app/services/Client', () => ({
  client: { get: jest.fn() },
}));
jest.mock('@app/utilities/config', () => ({
  apiUrl: 'https://coop.example/api/courier/v1',
}));

const mockGet = client.get as jest.Mock;

describe('Statements: an amount the server could not give (row 352)', () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
  });

  it('shows no amount, never €0.00, beside a month that has a real 0', async () => {
    const result: Record<string, unknown> = {
      'earnings/statements': { months: ['2026-10', '2026-09', '2026-08'] },
      'earnings/statements/amounts': {
        amounts: [
          { month: '2026-10', amountCents: null, currencyCode: 'EUR' },
          { month: '2026-09', currencyCode: 'EUR' },
          { month: '2026-08', amountCents: 0, currencyCode: 'EUR' },
        ],
      },
    };
    mockGet.mockImplementation(async (url: string) => ({
      data: { error: null, result: result[url] },
    }));
    render(
      <QueryClientProvider client={queryClient}>
        <Statements
          navigation={{ goBack: jest.fn() } as any}
          {...({} as any)}
        />
      </QueryClientProvider>,
    );

    await screen.findByText('€0.00');
    const row = (month: string) =>
      within(screen.getByTestId(`statement-${month}`));
    expect(row('2026-08').getByText('€0.00')).toBeTruthy();
    expect(row('2026-10').queryByText(/€/)).toBeNull();
    expect(row('2026-09').queryByText(/€/)).toBeNull();
    // The month itself stays, with its files.
    expect(screen.getByLabelText('Statement, October 2026, PDF')).toBeTruthy();
  });
});
