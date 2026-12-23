import React from 'react';
import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
  renderHook,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useCancelledJobs } from '@app/hooks/useCancelledJobs';
import {
  acknowledgeJob,
  CancelledJob,
  loadAcknowledged,
} from '@app/services/cancelledJobs/cancelledJobs';
import { useFullScreenCardShowing } from '@app/services/fullScreenCards';
import { useSetAsideJobs } from '@app/services/setAsideJobs';
import { CancelledJobCard } from './CancelledJobCard';

jest.mock('@app/hooks/useCancelledJobs');

jest.mock('@app/services/cancelledJobs/cancelledJobs', () => {
  const actual = jest.requireActual(
    '@app/services/cancelledJobs/cancelledJobs',
  );
  return {
    ...actual,
    loadAcknowledged: jest.fn(),
    acknowledgeJob: jest.fn(),
  };
});

// Spec 0070 (AC-8, review fix): CancelledJobCard reports whether it covers the screen
// (null while reading storage, true while its modal is up, false otherwise) so Home shows
// one full screen card at a time and never opens two modals on a cold start.
describe('CancelledJobCard onShowingChange (spec 0070, AC-8)', () => {
  let queryClient: QueryClient;

  const prePickupCancelled: CancelledJob = {
    id: 'del-canc-1',
    orderReference: 'ORD-1',
    pickupName: 'Taverna',
    pickupBusinessName: 'Ouzeri Volos',
    pickupAddress: 'Iasonos 10, Volos',
    pickupPhoneNumber: '+302421011111',
    cancelledBy: 'RESTAURANT',
    cancelledAt: '2026-12-12T10:00:00.000Z',
    pickedUp: false,
    payAmount: 350,
    currencyCode: 'EUR',
    foodOutcome: null,
  };

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  beforeEach(() => {
    jest.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    (acknowledgeJob as jest.Mock).mockResolvedValue(undefined);
  });

  afterEach(() => {
    queryClient.clear();
  });

  it('reports null while loadAcknowledged is pending, then false when there are no jobs', async () => {
    let resolveLoad!: (ids: Set<string>) => void;
    (loadAcknowledged as jest.Mock).mockReturnValue(
      new Promise<Set<string>>(resolve => {
        resolveLoad = resolve;
      }),
    );
    (useCancelledJobs as jest.Mock).mockReturnValue({ data: [] });
    const onShowingChange = jest.fn();

    render(<CancelledJobCard onShowingChange={onShowingChange} />, { wrapper });

    // Unknown until phone storage answers: must be null, never false.
    await waitFor(() => expect(onShowingChange).toHaveBeenCalledWith(null));
    expect(onShowingChange).not.toHaveBeenCalledWith(false);

    await act(async () => {
      resolveLoad(new Set());
    });

    await waitFor(() =>
      expect(onShowingChange).toHaveBeenLastCalledWith(false),
    );
  });

  it('reports null -> true when a job shows, false on Later, true on notice open, and false on OK', async () => {
    let resolveLoad!: (ids: Set<string>) => void;
    (loadAcknowledged as jest.Mock).mockReturnValue(
      new Promise<Set<string>>(resolve => {
        resolveLoad = resolve;
      }),
    );
    (useCancelledJobs as jest.Mock).mockReturnValue({
      data: [prePickupCancelled],
    });
    const onShowingChange = jest.fn();
    const setAsideReader = renderHook(() => useSetAsideJobs());

    render(<CancelledJobCard onShowingChange={onShowingChange} />, { wrapper });

    await waitFor(() => expect(onShowingChange).toHaveBeenCalledWith(null));

    await act(async () => {
      resolveLoad(new Set());
    });

    await waitFor(() => expect(onShowingChange).toHaveBeenLastCalledWith(true));

    // Later moves the card behind a notice -> no longer covering the screen.
    fireEvent.press(screen.getByLabelText('Later'));
    await waitFor(() =>
      expect(onShowingChange).toHaveBeenLastCalledWith(false),
    );

    // Opening the set-aside notice reopens the full screen card -> covering again.
    const entry = setAsideReader.result.current.find(
      j => j.kind === 'job-cancelled',
    );
    expect(entry).toBeDefined();
    act(() => {
      entry!.open();
    });
    await waitFor(() => expect(onShowingChange).toHaveBeenLastCalledWith(true));

    // OK closes it for good -> no longer covering.
    await act(async () => {
      fireEvent.press(screen.getByText('OK'));
    });
    await waitFor(() =>
      expect(onShowingChange).toHaveBeenLastCalledWith(false),
    );
  });

  // Review of spec 0078 slice 4: the router's privacy notice must never open over this card.
  it('tells the full screen card store while its card covers the screen, and stops on Later, OK and unmount', async () => {
    (loadAcknowledged as jest.Mock).mockResolvedValue(new Set());
    (useCancelledJobs as jest.Mock).mockReturnValue({
      data: [prePickupCancelled],
    });
    const reader = renderHook(() => useFullScreenCardShowing());
    const setAsideReader = renderHook(() => useSetAsideJobs());
    expect(reader.result.current).toBe(false);

    const card = render(<CancelledJobCard />, { wrapper });
    await waitFor(() => expect(reader.result.current).toBe(true));

    // Later: only the notice is left, so the screen is free again.
    fireEvent.press(screen.getByLabelText('Later'));
    await waitFor(() => expect(reader.result.current).toBe(false));

    // Opening the notice brings the card back.
    const entry = setAsideReader.result.current.find(
      j => j.kind === 'job-cancelled',
    );
    expect(entry).toBeDefined();
    act(() => {
      entry!.open();
    });
    await waitFor(() => expect(reader.result.current).toBe(true));

    // Unmounting while it shows stops it counting.
    act(() => card.unmount());
    expect(reader.result.current).toBe(false);
  });

  it('stops counting once OK closes the card for good', async () => {
    (loadAcknowledged as jest.Mock).mockResolvedValue(new Set());
    (useCancelledJobs as jest.Mock).mockReturnValue({
      data: [prePickupCancelled],
    });
    const reader = renderHook(() => useFullScreenCardShowing());
    render(<CancelledJobCard />, { wrapper });
    await waitFor(() => expect(reader.result.current).toBe(true));

    await act(async () => {
      fireEvent.press(screen.getByText('OK'));
    });
    await waitFor(() => expect(reader.result.current).toBe(false));
  });

  it('does not count while there is no cancelled job or storage has not answered', async () => {
    (loadAcknowledged as jest.Mock).mockReturnValue(
      new Promise<Set<string>>(() => {}),
    );
    (useCancelledJobs as jest.Mock).mockReturnValue({
      data: [prePickupCancelled],
    });
    const reader = renderHook(() => useFullScreenCardShowing());
    render(<CancelledJobCard />, { wrapper });
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 20));
    });
    expect(reader.result.current).toBe(false);
  });
});
