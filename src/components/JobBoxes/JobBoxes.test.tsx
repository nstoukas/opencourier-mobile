import React from 'react';
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import * as dialog from '@app/services/dialog';
import { OrderStatus } from '@app/types/enums';
import { Order, SplitRequest } from '@app/types/types';
import { coopClock } from '@app/utilities/timeWorked';
import { JobBoxes } from './JobBoxes';

// Spec 0086 (AC-8, AC-9): the boxes as drawn, with their own clocks.
const NOW = 1_800_000_000_000;

const order = (extra: Partial<Order> = {}): Order =>
  ({
    id: 'del-1',
    status: OrderStatus.courier_arrived_at_pickup_location,
    splitRequest: null,
    removalRequest: null,
    ...extra,
  } as unknown as Order);

let showDialog: jest.SpyInstance;

beforeEach(async () => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
  showDialog = jest.spyOn(dialog, 'showDialog').mockImplementation(() => {});
  await i18n.changeLanguage('en');
});

afterEach(async () => {
  cleanup();
  jest.useRealTimers();
  showDialog.mockRestore();
  await i18n.changeLanguage('en');
});

it('the wait clock counts up each second', () => {
  const view = render(
    <JobBoxes order={order({ arrivedAtOnPhone: NOW - 372_000 })} />,
  );
  expect(view.getByText('Waiting 6:12')).toBeTruthy();
  act(() => {
    jest.advanceTimersByTime(1000);
  });
  expect(view.getByText('Waiting 6:13')).toBeTruthy();
});

it('the split box counts up, and drops "Leave from" when that time comes', () => {
  const leaveFrom = NOW + 2000;
  const view = render(
    <JobBoxes
      order={order({
        splitRequest: { status: 'OPEN' } as SplitRequest,
        splitCreatedAtOnPhone: NOW - 185_000,
        splitLeaveFromOnPhone: leaveFrom,
        arrivedAtOnPhone: NOW - 372_000,
      })}
    />,
  );
  expect(view.getByText('Waiting for the split · 3:05')).toBeTruthy();
  expect(view.getByText(`Leave from ${coopClock(leaveFrom)}`)).toBeTruthy();
  expect(view.queryByText(/6:12/)).toBeNull();
  act(() => {
    jest.advanceTimersByTime(2000);
  });
  expect(view.getByText('Waiting for the split · 3:07')).toBeTruthy();
  expect(view.queryByText(/Leave from/)).toBeNull();
});

it.each([
  [
    'split-refused',
    {
      splitRequest: {
        status: 'REFUSED',
        adminNote: 'Turn the platter sideways',
      } as SplitRequest,
    },
    'Dispatch says it fits',
  ],
  [
    'removal-declined',
    {
      removalRequest: {
        status: 'DECLINED',
        decisionNote: 'Turn the platter sideways',
      },
    },
    'Dispatch said no',
  ],
])(
  '%s: one line of the note, a button that opens the whole of it in the dialog',
  (key, extra, title) => {
    const view = render(<JobBoxes order={order(extra as Partial<Order>)} />);
    const box = view.getByTestId(`job-box-${key}`);
    expect(box.props.accessibilityRole).toBe('button');
    expect(box.props.accessibilityLabel).toBe(
      `${title}. Turn the platter sideways`,
    );
    expect(
      view.getByText('Turn the platter sideways').props.numberOfLines,
    ).toBe(1);
    fireEvent.press(box);
    expect(showDialog).toHaveBeenCalledTimes(1);
    expect(showDialog).toHaveBeenCalledWith({
      title,
      body: 'Turn the platter sideways',
    });
  },
);

it.each([
  ['en', '(text erased)'],
  ['el', '(το κείμενο διαγράφηκε)'],
])(
  'an erased note says so in %s, is not a button and opens nothing',
  async (language, erased) => {
    await i18n.changeLanguage(language);
    const view = render(
      <JobBoxes
        order={order({
          removalRequest: {
            status: 'DECLINED',
            decisionNote: null,
            textErasedAt: '2027-01-01T00:00:00Z',
          },
        } as unknown as Partial<Order>)}
      />,
    );
    const box = view.getByTestId('job-box-removal-declined');
    expect(box.props.accessibilityRole).toBe('text');
    expect(view.getByText(erased).props.numberOfLines).toBeUndefined();
    fireEvent.press(box);
    expect(showDialog).not.toHaveBeenCalled();
  },
);

it('a box that opens nothing cuts no words (AC-21)', () => {
  const view = render(
    <JobBoxes
      order={order({
        removalRequest: { status: 'OPEN' },
      } as unknown as Partial<Order>)}
    />,
  );
  expect(
    view.getByText(i18n.t('translations:removal_waiting')).props.numberOfLines,
  ).toBeUndefined();
});
