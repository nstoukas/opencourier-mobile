import React from 'react';
import { PixelRatio, StyleSheet } from 'react-native';
// @ts-expect-error React Native ships no types for this file.
import * as dimensions from 'react-native/Libraries/Utilities/useWindowDimensions';
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { OrderStatus } from '@app/types/enums';
import { Order } from '@app/types/types';
import { Button } from '@app/components/Button/Button';
import { clearPickedUpTimes } from '@app/services/pickupTimes';
import { canMoveDropoffPin } from '@app/utilities/jobCard';
import { InProgressCell } from './InProgressCell';

jest.mock('@app/hooks/useOrder', () => () => ({ imHere: jest.fn() }));

const NOW = 1_800_000_000_000;

const baseOrder: Order = {
  id: 'c3924f7e-98b3-4f9e-a89a-0123456789ab',
  status: OrderStatus.dispatched,
  pickupBusinessName: 'Souvlaki Bar',
  pickupLocationFormattedAddress: 'Iasonos 12, Volos 382 21',
  pickupLocation: { street: 'Iasonos', houseNumber: '12' },
  pickupPhoneNumber: '+302421011111',
  dropoffName: 'Maria Papadopoulou',
  dropoffLocationFormattedAddress: 'Dimitriadis 45, Volos',
  dropoffPhoneNumber: '+306912345678',
  dropoffFloor: '3',
  dropoffDoorbell: 'Kostas',
  orderItems: [{ name: 'Pita Souvlaki', quantity: 2 }],
} as unknown as Order;

const AT_RESTAURANT = OrderStatus.courier_arrived_at_pickup_location;
const AT_DOOR = OrderStatus.courier_arrived_at_dropoff_location;

const jobActions = {
  onNavigate: jest.fn(),
  onCallRestaurant: jest.fn(),
  onReportIssue: jest.fn(),
};
const onCallCustomer = jest.fn();
const onTextCustomer = jest.fn();

const draw = (
  overrides: Partial<Order> = {},
  props: Partial<React.ComponentProps<typeof InProgressCell>> = {},
  movingPin = false,
) => {
  const order = { ...baseOrder, ...overrides } as Order;
  return render(
    <InProgressCell
      order={order}
      jobActions={{ order, ...jobActions, movingPin }}
      onCallCustomer={onCallCustomer}
      onTextCustomer={onTextCustomer}
      {...props}
    />,
  );
};
type View = ReturnType<typeof draw>;

// Every word drawn, one line per <Text>, the hair space before a Greek capital left out.
const words = (view: View): string[] => {
  const flat = (node: any): string =>
    node === null || node === undefined || typeof node === 'boolean'
      ? ''
      : typeof node === 'string' || typeof node === 'number'
      ? String(node)
      : Array.isArray(node)
      ? node.map(flat).join('')
      : flat(node.children);
  const found: string[] = [];
  const walk = (node: any) => {
    if (!node || typeof node === 'string') {
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(walk);
    } else if (node.type === 'Text') {
      found.push(flat(node).replace(/\u200a/g, ''));
    } else {
      walk(node.children);
    }
  };
  walk(view.toJSON());
  return found;
};
const title = (view: View): string =>
  String(view.getByTestId('job-title').props.children).replace(/\u200a/g, '');
// The titles of the panel's own buttons, top to bottom.
const buttons = (view: View): string[] =>
  view.UNSAFE_queryAllByType(Button).map(button => button.props.title);
const pressButton = (view: View, name: string) =>
  fireEvent.press(
    view
      .UNSAFE_queryAllByType(Button)
      .find(button => button.props.title === name)!,
  );

beforeEach(async () => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
  clearPickedUpTimes();
  await i18n.changeLanguage('en');
});

afterEach(async () => {
  cleanup();
  jest.useRealTimers();
  jest.restoreAllMocks();
  await i18n.changeLanguage('en');
});

describe('on the way to the restaurant (spec 0086, AC-4)', () => {
  it('shows, in order: the small line, the street as title, the name with km, the code, box and leg, the ready line, the notes line, then Navigate with ⋯', () => {
    const view = draw(
      {
        boxSize: 'LARGE',
        legNumber: 1,
        legCount: 2,
        readyAtOnPhone: NOW + 8 * 60_000,
        pickupNotes: 'Back door',
      } as Partial<Order>,
      { toRestaurant: { km: '1.2', minutes: 4 } },
    );
    expect(words(view).slice(0, 5)).toEqual([
      'To the restaurant',
      'Iasonos 12',
      'Souvlaki Bar · 1.2 km · 4 min',
      '#6789ab for Maria · Large order · Leg 1 of 2',
      'Preparing, ~8 min',
    ]);
    expect(view.getByTestId('job-notes-line')).toBeTruthy();
    expect(buttons(view)).toEqual(['Navigate']);
    expect(view.getByTestId('job-actions-button')).toBeTruthy();
    pressButton(view, 'Navigate');
    expect(jobActions.onNavigate).toHaveBeenCalledWith(
      expect.objectContaining({ id: baseOrder.id }),
    );
  });

  it('leaves unknown parts out, with no stray separators', () => {
    const view = draw();
    expect(words(view).slice(0, 4)).toEqual([
      'To the restaurant',
      'Iasonos 12',
      'Souvlaki Bar',
      '#6789ab for Maria',
    ]);
    expect(view.queryByTestId('job-ready-line')).toBeNull();
    expect(view.queryByTestId('job-dropoff-place')).toBeNull();
  });

  it.each([
    ['the number in its own field', 'Iasonos', '12', 'Iasonos 12'],
    ['the number typed in the street', 'Iasonos 12', '', 'Iasonos 12'],
    [
      'no number known',
      'Iasonos',
      '',
      'Iasonos 12, Volos 382 21', // the whole address
    ],
    ['no street at all', '', '', 'Iasonos 12, Volos 382 21'],
    ['a letter after the number', 'Ιάσονος 50Α', '', 'Ιάσονος 50Α'],
    ['a range of numbers', 'Ιάσονος 50-52', '', 'Ιάσονος 50-52'],
    ['a number typed in the street, in Greek', 'Ιάσονος 50', '', 'Ιάσονος 50'],
    [
      'a street named for a day ("28ης"), no number',
      '28ης Οκτωβρίου',
      '',
      'Iasonos 12, Volos 382 21',
    ],
    [
      'a street named for a day ("28"), no number',
      '28 Οκτωβρίου',
      '',
      'Iasonos 12, Volos 382 21',
    ],
    [
      'a street named for a day, with its number',
      '28 Οκτωβρίου',
      '45',
      '28 Οκτωβρίου 45',
    ],
  ])('title with %s', (_name, street, houseNumber, expected) => {
    const view = draw({
      pickupLocation: { street, houseNumber },
    } as unknown as Partial<Order>);
    expect(title(view)).toBe(expected);
  });

  it("falls back to the location's own formatted address, then the restaurant name", () => {
    expect(
      title(
        draw({
          pickupLocationFormattedAddress: undefined,
          pickupLocation: { formattedAddress: 'Ermou 3, Volos' },
        } as unknown as Partial<Order>),
      ),
    ).toBe('Ermou 3, Volos');
    cleanup();
    expect(
      title(
        draw({
          pickupLocationFormattedAddress: undefined,
          pickupLocation: undefined,
        } as unknown as Partial<Order>),
      ),
    ).toBe('Souvlaki Bar');
  });

  it('takes pickupName when there is no business name', () => {
    const view = draw({
      pickupBusinessName: undefined,
      pickupName: 'Nikos',
    } as unknown as Partial<Order>);
    expect(words(view)[2]).toBe('Nikos');
  });

  it('cuts no line but the notes line (AC-21)', () => {
    const view = draw({ pickupNotes: 'A long note' } as Partial<Order>, {
      toRestaurant: { km: '1.2', minutes: 4 },
    });
    const cut = view
      .UNSAFE_queryAllByType(require('react-native').Text)
      .filter(node => node.props.numberOfLines !== undefined)
      // A button's words may take two lines.
      .filter(node => node.props.numberOfLines !== 2)
      .map(node => node.props.children);
    expect(cut).toEqual(['A long note']);
  });
});

describe('at the restaurant (AC-5)', () => {
  it('titles the order code with the first name, then name and address, box and leg, and the Items button with ⋯', () => {
    const view = draw({
      status: AT_RESTAURANT,
      boxSize: 'SMALL',
      legNumber: 2,
      legCount: 3,
    } as Partial<Order>);
    expect(title(view)).toBe('#6789ab for Maria');
    expect(words(view)).toContain('Souvlaki Bar · Iasonos 12, Volos 382 21');
    expect(view.getByTestId('job-size').props.children).toBe(
      'Small order · Leg 2 of 3',
    );
    expect(words(view)).not.toContain('To the restaurant');
    expect(buttons(view)).toEqual(['1 item']);
    expect(view.getByTestId('job-actions-button')).toBeTruthy();
  });

  it('the Items button opens the items sheet', () => {
    const view = draw({ status: AT_RESTAURANT });
    expect(view.queryByTestId('job-items-sheet')).toBeNull();
    pressButton(view, '1 item');
    expect(view.getByTestId('job-items-sheet')).toBeTruthy();
    expect(view.getByText('2 × Pita Souvlaki')).toBeTruthy();
  });

  it.each([undefined, null, []])(
    'with no items (%p) there is no Items button, and Navigate stands beside ⋯ instead',
    orderItems => {
      const view = draw({
        status: AT_RESTAURANT,
        orderItems,
      } as unknown as Partial<Order>);
      expect(buttons(view)).toEqual(['Navigate']);
    },
  );
});

describe('after the pickup and at the door (AC-6)', () => {
  it.each([OrderStatus.picked_up, OrderStatus.on_the_way])(
    'on the way (%s): name, address, floor and bell, leg, km, Navigate above Call, Message and ⋯',
    status => {
      const view = draw(
        { status, legNumber: 1, legCount: 2 } as Partial<Order>,
        { toCustomer: { km: '0.8', minutes: 3 } },
      );
      expect(title(view)).toBe('Maria Papadopoulou');
      expect(view.getByTestId('job-address').props.children).toBe(
        'Dimitriadis 45, Volos',
      );
      expect(view.getByTestId('job-floor-bell').props.children).toBe(
        'Floor 3 · Doorbell Kostas',
      );
      expect(view.getByTestId('job-leg').props.children).toBe('Leg 1 of 2');
      expect(view.getByTestId('job-distance').props.children).toBe(
        '0.8 km · 3 min',
      );
      expect(buttons(view)).toEqual(['Navigate', 'Call', 'Message']);
      // The restaurant's line is gone after the pickup.
      expect(words(view).join('\n')).not.toContain('Souvlaki Bar');
    },
  );

  it('at the door: no km, no Navigate button', () => {
    const view = draw(
      { status: AT_DOOR },
      { toCustomer: { km: '0.0', minutes: 0 } },
    );
    expect(view.queryByTestId('job-distance')).toBeNull();
    expect(words(view).join('\n')).not.toMatch(/ km /);
    expect(buttons(view)).toEqual(['Call', 'Message']);
  });

  it('a missing name makes the address the title, said once', () => {
    const view = draw({ status: AT_DOOR, dropoffName: undefined });
    expect(title(view)).toBe('Dimitriadis 45, Volos');
    expect(view.queryByTestId('job-address')).toBeNull();
    expect(
      words(view).filter(line => line === 'Dimitriadis 45, Volos'),
    ).toHaveLength(1);
  });

  it('never drops to the bare street: the address is the whole formatted one', () => {
    const view = draw({
      status: AT_DOOR,
      dropoffLocationFormattedAddress: undefined,
      dropoffLocation: {
        formattedAddress: 'Ermou 7, Volos',
        street: 'Ermou',
      },
    } as unknown as Partial<Order>);
    expect(view.getByTestId('job-address').props.children).toBe(
      'Ermou 7, Volos',
    );
  });

  it('a missing number leaves out Call and Message, and ⋯ stands beside Navigate, or alone', () => {
    const onTheWay = draw({
      status: OrderStatus.picked_up,
      dropoffPhoneNumber: undefined,
    });
    expect(buttons(onTheWay)).toEqual(['Navigate']);
    expect(onTheWay.getByTestId('job-actions-button')).toBeTruthy();
    cleanup();
    // At the door with nothing else, Navigate stays beside ⋯.
    const door = draw({ status: AT_DOOR, dropoffPhoneNumber: undefined });
    expect(buttons(door)).toEqual(['Navigate']);
  });

  it('Call calls this customer; Message opens a sheet of the three ready texts, a tap closes it and sends that one (AC-16)', () => {
    const view = draw({ status: OrderStatus.picked_up });
    pressButton(view, 'Call');
    expect(onCallCustomer).toHaveBeenCalledWith(
      expect.objectContaining({ id: baseOrder.id }),
    );
    expect(view.queryByTestId('job-messages-sheet')).toBeNull();
    pressButton(view, 'Message');
    expect(view.getByTestId('job-messages-sheet')).toBeTruthy();
    expect(buttons(view)).toEqual(
      expect.arrayContaining([
        "I'm outside",
        'Arriving in 5 min',
        "Can't find the entrance",
      ]),
    );
    expect(onTextCustomer).not.toHaveBeenCalled();
    pressButton(view, 'Arriving in 5 min');
    expect(onTextCustomer).toHaveBeenCalledTimes(1);
    expect(onTextCustomer).toHaveBeenCalledWith(
      expect.objectContaining({ id: baseOrder.id }),
      'Φτάνω σε 5 λεπτά. / Arriving in 5 min.',
    );
    expect(view.queryByTestId('job-messages-sheet')).toBeNull();
  });

  it('says the phone is being located under the address while the pin moves', () => {
    const view = draw({ status: AT_DOOR }, {}, true);
    expect(words(view)).toContain('Finding your location…');
    cleanup();
    expect(words(draw({ status: AT_DOOR }))).not.toContain(
      'Finding your location…',
    );
  });

  it('the pin can be moved at the door only, once per delivery (spec 0016)', () => {
    const at = (extra: object) =>
      canMoveDropoffPin({ ...baseOrder, ...extra } as Order);
    expect(at({ status: AT_DOOR })).toBe(true);
    expect(at({ status: AT_DOOR, dropoffPointCorrectedAt: 'x' })).toBe(false);
    for (const status of Object.values(OrderStatus)) {
      if (status !== AT_DOOR) {
        expect(at({ status })).toBe(false);
      }
    }
  });
});

describe('the free hand back time (AC-7)', () => {
  const inWindow = {
    dropoffArea: 'Center',
    dropoffLocation: { street: 'Κωνσταντά', houseNumber: '112' },
    handBackUntilOnPhone: NOW + 5_000,
    boxSize: 'LARGE',
    pickupNotes: 'Back door',
  } as unknown as Partial<Order>;

  it('hides the first name, phone, floor and doorbell everywhere and says where the order goes; code, size and notes stay', () => {
    const view = draw(inWindow, { toCustomer: { km: '2.0', minutes: 7 } });
    const all = words(view).join('\n');
    expect(all).not.toMatch(/Maria|Papadopoulou|Kostas|Floor|\+3069/);
    expect(words(view)).toContain('#6789ab · Large order');
    expect(view.getByTestId('job-dropoff-place').props.children).toBe(
      'Drop off: Center, Κωνσταντά 112 · 2.0 km · 7 min',
    );
    expect(view.getByTestId('job-notes-line')).toBeTruthy();
  });

  it('when it ends with the panel open, the name appears and the place line goes, by itself', () => {
    const view = draw(inWindow);
    expect(words(view).join('\n')).not.toContain('Maria');
    act(() => {
      jest.advanceTimersByTime(5_000);
    });
    expect(words(view)).toContain('#6789ab for Maria · Large order');
    expect(view.queryByTestId('job-dropoff-place')).toBeNull();
  });

  it('shows the name again once the rider has arrived, inside the minute', () => {
    const view = draw({ ...inWindow, status: AT_RESTAURANT });
    expect(title(view)).toBe('#6789ab for Maria');
    expect(view.queryByTestId('job-dropoff-place')).toBeNull();
  });

  it('two orders together: the list says where, so the panel has no place line, and the name stays hidden (spec 0083)', () => {
    const view = draw(inWindow, { isOneOfTwo: true });
    expect(view.queryByTestId('job-dropoff-place')).toBeNull();
    expect(words(view).join('\n')).not.toContain('Maria');
  });

  it('says it in Greek', async () => {
    await i18n.changeLanguage('el');
    const view = draw({ ...inWindow, dropoffArea: 'Κέντρο' });
    expect(view.getByTestId('job-dropoff-place').props.children).toBe(
      'Παράδοση: Κέντρο, Κωνσταντά 112',
    );
    expect(words(view)[0]).toBe('Προς το κατάστημα');
  });
});

describe('minutes in words (New words)', () => {
  it.each([
    ['el', 1, '1.0 km · 1 λεπτό'],
    ['el', 3, '1.0 km · 3 λεπτά'],
    ['en', 1, '1.0 km · 1 min'],
    ['en', 3, '1.0 km · 3 min'],
  ])('%s, %d', async (language, minutes, expected) => {
    await i18n.changeLanguage(language);
    const view = draw(
      { status: OrderStatus.picked_up },
      { toCustomer: { km: '1.0', minutes } },
    );
    expect(view.getByTestId('job-distance').props.children).toBe(expected);
  });
});

describe('a job that is over (AC-12)', () => {
  it.each([OrderStatus.dropped_off, OrderStatus.canceled])(
    'keeps the last panel without any button (%s)',
    status => {
      const view = draw({ status });
      expect(title(view)).toBe('Maria Papadopoulou');
      expect(buttons(view)).toEqual([]);
      expect(view.queryByTestId('job-actions-button')).toBeNull();
    },
  );
});

describe('large letters (AC-21)', () => {
  const rowOfMore = (view: View) => {
    let node = view.getByTestId('job-actions-button').parent;
    while (
      node &&
      StyleSheet.flatten(node.props.style)?.flexDirection !== 'row'
    ) {
      node = node.parent;
    }
    return node!;
  };
  const beside = (view: View): string[] =>
    rowOfMore(view)
      .findAllByType(Button)
      .map(button => button.props.title);

  it.each([
    [1, ['Call', 'Message']],
    [1.3, ['Call', 'Message']],
    [2, ['Message']],
  ])('at font scale %d the buttons beside ⋯ are %p', (fontScale, expected) => {
    jest
      .spyOn(dimensions, 'default')
      .mockReturnValue({ width: 360, height: 640, scale: 2, fontScale });
    jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(fontScale);
    const view = draw({ status: OrderStatus.picked_up });
    expect(beside(view)).toEqual(expected);
    // Every button is still on the panel, stacked above the row.
    expect(buttons(view)).toEqual(['Navigate', 'Call', 'Message']);
  });
});

describe('outline edges (spec 0082, AC-7)', () => {
  it('Call, Message and ⋯ have a 2 px input (#8f8d88) edge', () => {
    const view = draw({ status: AT_DOOR });
    for (const name of ['Call the customer', 'Text the customer']) {
      const node = view.getByRole('button', { name });
      const style = StyleSheet.flatten(node.props.style);
      expect([style.borderWidth, style.borderColor]).toEqual([2, '#8f8d88']);
    }
    const more = StyleSheet.flatten(
      view.getByTestId('job-actions-button').props.style,
    );
    expect([more.borderWidth, more.borderColor]).toEqual([2, '#8f8d88']);
  });
});

it('never draws a route unavailable line (spec 0084, AC-19)', () => {
  const view = draw();
  expect(
    view.queryByText(i18n.t('translations:route_not_available')),
  ).toBeNull();
});

describe('the Items button at large letters (row 333)', () => {
  it.each([
    [1, false],
    [1.3, false],
    [1.31, true],
    [2, true],
  ])(
    'at font scale %d says only the count: %p; a screen reader always hears the whole line',
    (fontScale, countOnly) => {
      jest
        .spyOn(dimensions, 'default')
        .mockReturnValue({ width: 360, height: 640, scale: 2, fontScale });
      jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(fontScale);
      const view = draw({
        status: OrderStatus.courier_arrived_at_pickup_location,
        orderItems: [
          { name: 'Gyros', quantity: 2 },
          { name: 'Cola', quantity: 1, kind: 'DRINK' },
        ],
      } as unknown as Partial<Order>);

      const items = view
        .UNSAFE_queryAllByType(Button)
        .find(button => button.props.icon && button.props.accessibilityLabel)!;
      const line: string = items.props.accessibilityLabel;
      const count = i18n.t('translations:items_count', { count: 2 });
      // The whole line says more than the count: the drink to check.
      expect(line).toContain(count);
      expect(line.length).toBeGreaterThan(count.length);
      expect(items.props.title).toBe(countOnly ? count : line);
      expect(view.getByRole('button', { name: line })).toBeTruthy();
    },
  );
});
