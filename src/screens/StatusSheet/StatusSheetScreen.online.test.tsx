import React, { useState } from 'react';
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@app/localization/i18n';
import {
  DIALOG_GUARD_MS,
  DialogHost,
} from '@app/components/DialogHost/DialogHost';
import { clearDialogs } from '@app/services/dialog';
import { services } from '@app/services/service';
import { UserStatus } from '@app/types/types';
import { QueryKeys } from '@app/utilities/queryKeys';
import { StatusSheetScreen } from './StatusSheetScreen';

// Set by the stand in for the navigator below.
let mockCloseSheet: () => void;
jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  return {
    ...actual,
    useNavigation: () => ({ goBack: () => mockCloseSheet() }),
  };
});

// Spec 0093 (AC-15): the sheet closes before it asks, so the answer comes when the screen that asked is
// gone. The real status change and the real `useUser` are used; only the server calls are stood in for.
describe('choosing Online on the status sheet reaches the server', () => {
  let queryClient: QueryClient;

  const Navigator = () => {
    const [isOpen, setOpen] = useState(true);
    mockCloseSheet = () => setOpen(false);
    return (
      <>
        {isOpen ? <StatusSheetScreen /> : null}
        <DialogHost />
      </>
    );
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(1_800_000_000_000);
    clearDialogs();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { gcTime: Infinity },
        mutations: { gcTime: Infinity },
      },
    });
    queryClient.setQueryData([QueryKeys.user], {
      id: 'rider-1',
      status: UserStatus.Offline,
    });
  });

  afterEach(() => {
    cleanup();
    clearDialogs();
    queryClient.clear();
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('after the sheet has closed, Go Online in the dialog sends the new status', async () => {
    jest.spyOn(services.userService, 'getUser').mockResolvedValue({
      id: 'rider-1',
      status: UserStatus.Offline,
    } as any);
    const setStatus = jest
      .spyOn(services.userService, 'setUserStatus')
      .mockResolvedValue({} as any);
    const view = render(
      <QueryClientProvider client={queryClient}>
        <Navigator />
      </QueryClientProvider>,
    );

    fireEvent.press(view.getByTestId(`status-choice-${UserStatus.Online}`));
    expect(view.queryByTestId(`status-choice-${UserStatus.Online}`)).toBeNull();
    expect(setStatus).not.toHaveBeenCalled();

    await act(async () => {
      jest.advanceTimersByTime(DIALOG_GUARD_MS);
    });
    await act(async () => {
      fireEvent.press(view.getByText('Go Online'));
    });
    await act(async () => {
      jest.advanceTimersByTime(100);
    });

    expect(setStatus).toHaveBeenCalledTimes(1);
    expect(setStatus).toHaveBeenCalledWith(UserStatus.Online);
  });
});
