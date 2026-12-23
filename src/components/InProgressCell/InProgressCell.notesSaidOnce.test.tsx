import React from 'react';
import {
  cleanup,
  fireEvent,
  render,
  within,
} from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { OrderStatus } from '@app/types/enums';
import { Order } from '@app/types/types';
import { clearPickedUpTimes } from '@app/services/pickupTimes';
import { InProgressCell as Panel } from './InProgressCell';

jest.mock('@app/hooks/useOrder', () => () => ({ imHere: jest.fn() }));

// The panel takes the job's handlers in one object (spec 0086); these tests name them one by one.
const InProgressCell = ({
  order,
  onCallCustomer = jest.fn(),
  onTextCustomer = jest.fn(),
  addressNotesFor,
  ...handlers
}: Record<string, any>) => (
  <Panel
    order={order}
    onCallCustomer={onCallCustomer}
    onTextCustomer={onTextCustomer}
    addressNotesFor={addressNotesFor}
    jobActions={{ order, onReportIssue: jest.fn(), ...handlers }}
  />
);

// Row 235 (mobile half), on the real job card: at the drop off the rider sees
// the customer's note and the restaurant's note once each, under the right
// label, in English and in Greek, and never the English "Floor: · Doorbell:"
// line the restaurant app writes for admin (floor and doorbell are already in
// the address, in the rider's language). Notes stay one line on the card.
describe('InProgressCell notes said once (row 235)', () => {
  // The test round's order (row 214, area 4 F5), as the courier API sends it.
  // 'Floor: 3 · Doorbell: Papadopoulou\nRing twice' is request-web's shape 2,
  // the string its `composeAdminNote` tests pin (shared, review ruling).
  const order = (extra: Partial<Order> = {}): Order =>
    ({
      id: 'del-235-card',
      status: OrderStatus.picked_up,
      pickupBusinessName: 'Volos Test Kitchen',
      pickupLocationFormattedAddress: 'Iasonos 12, Volos',
      pickupPhoneNumber: '+302421011111',
      dropoffName: 'Maria Papadopoulou',
      dropoffLocationFormattedAddress: 'Dimitriadis 45, Volos',
      dropoffPhoneNumber: '+306912345678',
      dropoffFloor: '3',
      dropoffDoorbell: 'Papadopoulou',
      dropoffNotes: 'Floor: 3 · Doorbell: Papadopoulou\nRing twice',
      dropoffSellerNotes: 'Ring twice',
      orderItems: [{ name: 'Pita Souvlaki', quantity: 2 }],
      ...extra,
    } as unknown as Order);

  const props = {
    onCallRestaurant: jest.fn(),
    onCallCustomer: jest.fn(),
    onTextCustomer: jest.fn(),
    onNavigate: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    clearPickedUpTimes();
    await i18n.changeLanguage('en');
  });

  afterEach(async () => {
    cleanup();
    clearPickedUpTimes();
    await i18n.changeLanguage('en');
  });

  // Every text drawn on the card and its open sheet, one string each.
  const allTexts = (screen: ReturnType<typeof render>): string[] =>
    screen.UNSAFE_root.findAll(
      node => typeof node.props.children === 'string',
    ).map(node => node.props.children as string);

  const openNotes = (screen: ReturnType<typeof render>) => {
    fireEvent.press(screen.getByTestId('job-notes-line'));
    return within(screen.getByTestId('job-notes-sheet'));
  };

  describe.each([
    ['en', 'CUSTOMER', 'RESTAURANT'],
    ['el', 'ΠΕΛΑΤΗΣ', 'ΚΑΤΑΣΤΗΜΑ'],
  ])('in %s', (language, customerLabel, restaurantLabel) => {
    beforeEach(async () => {
      await i18n.changeLanguage(language);
    });

    it('the test round order: one note, the restaurant’s, once; no customer section', () => {
      const screen = render(<InProgressCell {...props} order={order()} />);

      // The one line on the card shows the note itself and no "+1".
      const line = screen.getByTestId('job-notes-line');
      expect(within(line).getByText('Ring twice')).toBeTruthy();
      expect(within(line).queryByText(/^\+\d/)).toBeNull();

      const sheet = openNotes(screen);
      expect(sheet.getByText(restaurantLabel)).toBeTruthy();
      expect(sheet.queryByText(customerLabel)).toBeNull();
      expect(sheet.getAllByText('Ring twice')).toHaveLength(1);
    });

    it('no English admin words anywhere on the card or in the notes sheet', () => {
      const screen = render(<InProgressCell {...props} order={order()} />);
      openNotes(screen);
      const texts = allTexts(screen).join('\n');
      expect(texts).not.toMatch(/Floor:|Doorbell:/);
      if (language === 'el') {
        // In Greek, floor and doorbell are said in Greek in the address.
        expect(texts).not.toMatch(/Floor|Doorbell/);
        expect(texts).toContain('Όροφος 3 · Κουδούνι Papadopoulou');
      } else {
        expect(texts).toContain('Floor 3 · Doorbell Papadopoulou');
      }
    });

    it('a customer’s own note and the restaurant’s each show once, under their own label', () => {
      const screen = render(
        <InProgressCell
          {...props}
          order={order({
            dropoffNotes:
              'Floor: 3 · Doorbell: Papadopoulou\nLeave it with the concierge',
          })}
        />,
      );

      // The card's one line starts with the customer's note, one line, "+1".
      const line = screen.getByTestId('job-notes-line');
      const first = within(line).getByText('Leave it with the concierge');
      expect(first.props.numberOfLines).toBe(1);
      expect(within(line).getByText('+1')).toBeTruthy();

      const sheet = openNotes(screen);
      expect(sheet.getByText(customerLabel)).toBeTruthy();
      expect(sheet.getByText(restaurantLabel)).toBeTruthy();
      expect(sheet.getAllByText('Leave it with the concierge')).toHaveLength(1);
      expect(sheet.getAllByText('Ring twice')).toHaveLength(1);
      expect(allTexts(screen).join('\n')).not.toMatch(/Floor:|Doorbell:/);
    });

    // Row 266: after a restaurant's edit the backend leaves the text as sent
    // in `dropoffNotes` and the note behind admin's line in
    // `dropoffSellerNotes` (the rider's copy).
    it('row 266: after the restaurant edits its note, the edited note shows once, as the restaurant’s, and the old one nowhere', () => {
      const screen = render(
        <InProgressCell
          {...props}
          order={order({
            dropoffNotes: 'Floor: 3 · Doorbell: Papadopoulou\nRing once',
            dropoffSellerNotes: 'Ring once',
          })}
        />,
      );

      const line = screen.getByTestId('job-notes-line');
      expect(within(line).getByText('Ring once')).toBeTruthy();
      expect(within(line).queryByText(/^\+\d/)).toBeNull();

      const sheet = openNotes(screen);
      expect(sheet.getByText(restaurantLabel)).toBeTruthy();
      expect(sheet.queryByText(customerLabel)).toBeNull();
      expect(sheet.getAllByText('Ring once')).toHaveLength(1);
      const texts = allTexts(screen).join('\n');
      expect(texts).not.toContain('Ring twice');
      expect(texts).not.toMatch(/Floor:|Doorbell:/);
    });

    it('row 266: a floor the restaurant corrected by hand reaches the rider once, under the restaurant’s label', () => {
      const corrected = 'Floor: 4 · Doorbell: Papadopoulou\nRing twice';
      const screen = render(
        <InProgressCell
          {...props}
          order={order({
            dropoffNotes: corrected,
            dropoffSellerNotes: corrected,
          })}
        />,
      );

      const line = screen.getByTestId('job-notes-line');
      expect(within(line).getByText(corrected)).toBeTruthy();
      expect(within(line).queryByText(/^\+\d/)).toBeNull();

      const sheet = openNotes(screen);
      expect(sheet.getByText(restaurantLabel)).toBeTruthy();
      expect(sheet.queryByText(customerLabel)).toBeNull();
      expect(sheet.getAllByText(corrected)).toHaveLength(1);
      // Its note is not said a second time on its own, as the customer's.
      expect(sheet.queryAllByText(/^Ring twice$/)).toHaveLength(0);
    });
  });
});
