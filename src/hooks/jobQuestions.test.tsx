import React from 'react';
import { Modal } from 'react-native';
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Geolocation from 'react-native-geolocation-service';
import i18n from '@app/localization/i18n';
import { Button, ButtonType } from '@app/components/Button/Button';
import {
  DIALOG_GUARD_MS,
  DialogHost,
} from '@app/components/DialogHost/DialogHost';
import { JobNotesLine } from '@app/components/JobNotesLine/JobNotesLine';
import { clearDialogs } from '@app/services/dialog';
import { services } from '@app/services/service';
import { OrderStatus } from '@app/types/enums';
import { Note, Order } from '@app/types/types';
import { useHandBack } from './useHandBack';
import { useLeaveWait } from './useLeaveWait';
import { useMoveDropoffPin } from './useMoveDropoffPin';
import { useWithdrawRemoval } from './useRemovalRequest';
import { useLeaveSplit } from './useSplitRequest';

// Spec 0086 (AC-17, AC-18, AC-20 and the table of dialogs): the job's questions in the real dialog.
// The action is first, the way out last; red where the spec says so; going back sends nothing.
const order = {
  id: 'del-question-1',
  status: OrderStatus.accepted,
} as unknown as Order;

let queryClient: QueryClient;
let spies: Record<string, jest.SpyInstance>;

type Ask = () => (order: Order) => void;

const questions: [string, Ask, string, ButtonType][] = [
  [
    'hand back',
    () => useHandBack('courier-1').handBack,
    'handBack',
    ButtonType.red,
  ],
  [
    'leaving a late restaurant',
    () => useLeaveWait('courier-1').leaveWait,
    'leaveWait',
    ButtonType.red,
  ],
  ['leaving a split', useLeaveSplit, 'leaveSplit', ButtonType.red],
  [
    'withdrawing a removal request',
    useWithdrawRemoval,
    'withdrawRemovalRequest',
    ButtonType.black,
  ],
  [
    'moving the pin',
    () => useMoveDropoffPin().movePin,
    'moveDropoffPin',
    ButtonType.black,
  ],
];

const Asker = ({ useAsk }: { useAsk: Ask }) => {
  const ask = useAsk();
  return <Button title="ask" onPress={() => ask(order)} />;
};

const draw = (children: React.ReactNode) =>
  render(
    <QueryClientProvider client={queryClient}>
      {children}
      <DialogHost />
    </QueryClientProvider>,
  );
type View = ReturnType<typeof draw>;

// The dialog's buttons (the host is drawn after the screen).
const dialogButtons = (view: View) =>
  view.UNSAFE_getAllByType(Button).filter(b => b.props.title !== 'ask');

const wait = () =>
  act(async () => {
    jest.advanceTimersByTime(DIALOG_GUARD_MS);
  });

beforeEach(async () => {
  jest.useFakeTimers();
  jest.setSystemTime(1_800_000_000_000);
  await i18n.changeLanguage('en');
  queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  const never = () => new Promise<never>(() => {});
  const orders = services.orderService as any;
  spies = Object.fromEntries(
    [
      'handBack',
      'leaveWait',
      'leaveSplit',
      'withdrawRemovalRequest',
      'moveDropoffPin',
    ].map(name => [
      name,
      jest.spyOn(orders, name as never).mockImplementation(never as never),
    ]),
  );
  (Geolocation.getCurrentPosition as jest.Mock).mockClear();
});

afterEach(() => {
  cleanup();
  clearDialogs();
  queryClient.clear();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const nothingSent = () => {
  for (const spy of Object.values(spies)) {
    expect(spy).not.toHaveBeenCalled();
  }
  expect(Geolocation.getCurrentPosition).not.toHaveBeenCalled();
};

describe.each(questions)('%s', (_name, useAsk, request, look) => {
  const ask = async () => {
    const view = draw(<Asker useAsk={useAsk} />);
    fireEvent.press(view.getByText('ask'));
    await wait();
    return view;
  };

  it('asks in the dialog: the action first, the way out last and outlined', async () => {
    const view = await ask();
    expect(dialogButtons(view).map(b => b.props.type)).toEqual([
      look,
      ButtonType.white,
    ]);
    nothingSent();
  });

  it('Android’s back button sends nothing', async () => {
    const view = await ask();
    act(() => {
      view.UNSAFE_getByType(Modal).props.onRequestClose();
    });
    expect(view.queryByTestId('dialog')).toBeNull();
    nothingSent();
  });

  it('its own button sends it', async () => {
    const view = await ask();
    const [action] = dialogButtons(view);
    await act(async () => {
      action.props.onPress();
    });
    if (request === 'moveDropoffPin') {
      // The pin reads the phone's position first.
      expect(Geolocation.getCurrentPosition).toHaveBeenCalledTimes(1);
    } else {
      expect(spies[request]).toHaveBeenCalledTimes(1);
    }
  });
});

describe('flagging a note (AC-15)', () => {
  const note = {
    id: 'note-1',
    note: 'Ring twice',
    upvotes: 0,
    upvotedByMe: false,
    flaggedByMe: false,
    mine: false,
  } as unknown as Note;
  const actions = {
    onAdd: jest.fn(),
    onEdit: jest.fn(),
    onDelete: jest.fn(),
    onUpvote: jest.fn(),
    onFlag: jest.fn(),
  };

  it('closes the sheet first, asks with a red button, and back flags nothing', async () => {
    const view = draw(
      <JobNotesLine
        notes={[{ author: 'riders', text: note.note, addressNote: note }]}
        addressNotes={actions}
      />,
    );
    fireEvent.press(view.getByTestId('job-notes-line'));
    fireEvent.press(view.getByTestId('address-note-flag-note-1'));

    // Never two of them open at once.
    expect(view.queryByTestId('job-notes-sheet')).toBeNull();
    expect(view.getByTestId('dialog')).toBeTruthy();
    expect(view.UNSAFE_getAllByType(Button).map(b => b.props.type)).toEqual([
      ButtonType.red,
      ButtonType.white,
    ]);
    await wait();
    act(() => {
      view
        .UNSAFE_getAllByType(Modal)
        .find(modal => modal.props.visible)!
        .props.onRequestClose();
    });
    expect(actions.onFlag).not.toHaveBeenCalled();
    expect(view.queryByTestId('dialog')).toBeNull();
  });
});
