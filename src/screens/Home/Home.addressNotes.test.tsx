import React from 'react';
import { Alert } from 'react-native';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18n from '@app/localization/i18n';
import { HomeScreen } from './Home';
import { Note, Order, User, UserStatus } from '@app/types/types';
import { OrderSetting, OrderStatus } from '@app/types/enums';
import { InProgressCell } from '@app/components/InProgressCell/InProgressCell';
import {
  DialogHost,
  DIALOG_GUARD_MS,
} from '@app/components/DialogHost/DialogHost';
import { ButtonType } from '@app/components/Button/Button';
import { clearDialogs } from '@app/services/dialog';
import { RootScreen } from '@app/navigation/types';
import { TabScreens } from '@app/navigation/tabs/types';

const mockDeleteNote = jest.fn();
jest.mock('@app/hooks/useAddressNotes', () => ({
  __esModule: true,
  default: () => ({
    toggleUpvote: jest.fn(),
    flagNote: jest.fn(),
    deleteNote: mockDeleteNote,
    isBusy: () => false,
  }),
}));

jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  const mockReact = require('react');
  return {
    ...actual,
    useIsFocused: () => true,
    useFocusEffect: (callback: () => void | (() => void)) => {
      mockReact.useEffect(() => callback(), [callback]);
    },
  };
});
jest.mock('@app/hooks/useDispatchState', () => ({
  useDispatchState: () => ({
    data: { current: null, next: null },
    refetch: jest.fn(),
  }),
  useIsDispatchStopped: () => false,
}));
jest.mock('@app/hooks/useJobContact', () => ({
  useJobContact: () => ({ data: {}, refetch: jest.fn() }),
}));
const mockUser = {
  id: 'courier-1',
  status: UserStatus.Online,
  deliverySetting: OrderSetting.manual,
} as User;
jest.mock('@app/hooks/useUser', () => () => ({
  user: mockUser,
  updateStatus: jest.fn(),
}));
jest.mock('@app/hooks/useLocationPermission', () => ({
  useLocationPermission: () => ({ locationPermission: true }),
}));
jest.mock('@app/hooks/useDeliveryRoute', () => ({
  useDeliveryRoute: () => ({ data: null }),
}));
jest.mock('@app/hooks/usePickupPoints', () => ({
  usePickupPoints: () => ({ data: [] }),
}));
jest.mock('@app/hooks/useNavigateTo', () => ({
  useNavigateTo: () => jest.fn(),
}));
jest.mock('@app/services/socket', () => ({
  useConnectionStatus: () => 'connected',
}));

const job = {
  id: 'delivery-notes',
  status: OrderStatus.dispatched,
  pickupBusinessName: 'Acropolis Grill',
  dropoffLocation: { street: 'Ermou', houseNumber: '15' },
  handBackUntilOnPhone: Date.now() - 60_000,
} as unknown as Order;

const mockOrders = {
  dataSourceNew: [],
  dataSourceInProgress: [job],
  serverInProgress: [job],
  timeLeftForOffer: jest.fn(),
  totalTimeForOffer: jest.fn(),
  waitedTimeForOffer: jest.fn(),
  refetchNew: jest.fn(),
  refetchInProgress: jest.fn(),
  declineOrderFn: jest.fn(),
  acceptOrderFn: jest.fn(),
  isLoading: false,
};
jest.mock('@app/hooks/useHomeOrders', () => ({
  useHomeOrders: () => mockOrders,
}));

const tr = (key: string) => i18n.t(`translations:${key}`);
const note: Note = {
  id: 'note-7',
  note: 'Side door',
  upvotes: 0,
  upvotedByMe: false,
  flaggedByMe: false,
  mine: true,
};

// Spec 0091 (AC-14, AC-15): what Home hands to the note page, and the delete question.
describe('HomeScreen address notes', () => {
  const navigation: any = { navigate: jest.fn(), setOptions: jest.fn() };
  let client: QueryClient;
  let alert: jest.SpyInstance;

  const actionsFor = (stop: 'PICKUP' | 'DROPOFF', shown: Order = job) => {
    client = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity },
        mutations: { retry: false, gcTime: Infinity },
      },
    });
    const view = render(
      <QueryClientProvider client={client}>
        <NavigationContainer>
          <HomeScreen
            navigation={navigation}
            route={{ key: 'k', name: TabScreens.Home } as any}
          />
          <DialogHost />
        </NavigationContainer>
      </QueryClientProvider>,
    );
    return view.UNSAFE_getByType(InProgressCell).props.addressNotesFor!(
      shown,
      stop,
    );
  };
  const press = async (key: string) => {
    await act(async () => {
      jest.advanceTimersByTime(DIALOG_GUARD_MS + 1);
    });
    await act(async () => {
      fireEvent.press(screen.getByText(tr(key)));
    });
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    act(() => {
      clearDialogs();
      jest.runOnlyPendingTimers();
    });
    client.clear();
    jest.useRealTimers();
    alert.mockRestore();
  });

  it.each([
    ['PICKUP', 'Acropolis Grill'],
    ['DROPOFF', 'Ermou 15'],
  ] as const)(
    'hands the words for the %s place over, for a new note and for an edit',
    (stop, place) => {
      const actions = actionsFor(stop);
      act(() => {
        actions.onAdd();
        actions.onEdit(note);
      });

      expect(navigation.navigate.mock.calls).toEqual([
        [RootScreen.AddNoteModal, { deliveryId: job.id, stop, place }],
        [RootScreen.AddNoteModal, { noteToEdit: note, place }],
      ]);
    },
  );

  it('hands no place over when neither is known', () => {
    const actions = actionsFor('DROPOFF', {
      ...job,
      dropoffLocation: undefined,
    } as any);
    act(() => actions.onAdd());

    expect(navigation.navigate.mock.calls[0][1].place).toBeFalsy();
  });

  it('asks "Delete your note?" with a red Delete and Cancel, on no screen of its own', async () => {
    const actions = actionsFor('PICKUP');
    await act(async () => actions.onDelete(note));

    expect(screen.getByText(tr('address_note_delete_title'))).toBeTruthy();
    expect(screen.getByText(tr('address_note_delete_body'))).toBeTruthy();
    expect(screen.UNSAFE_getByProps({ title: tr('delete') }).props.type).toBe(
      ButtonType.red,
    );
    expect(navigation.navigate).not.toHaveBeenCalled();
    expect(mockDeleteNote).not.toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalled();

    await press('delete');
    expect(mockDeleteNote.mock.calls).toEqual([['note-7']]);
  });

  it.each(['cancel', 'outside'])('%s deletes nothing', async way => {
    const actions = actionsFor('PICKUP');
    await act(async () => actions.onDelete(note));
    if (way === 'cancel') {
      await press('cancel');
    } else {
      await act(async () => {
        jest.advanceTimersByTime(DIALOG_GUARD_MS + 1);
      });
      await act(async () => {
        fireEvent.press(
          screen.getByTestId('dialog-outside', { includeHiddenElements: true }),
        );
      });
    }

    expect(screen.queryByTestId('dialog')).toBeNull();
    expect(mockDeleteNote).not.toHaveBeenCalled();
  });
});
