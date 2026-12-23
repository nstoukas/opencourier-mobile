import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { Order } from '@app/types/types';
import { OrderLine, orderLineOf } from './OrderLine';

// Spec 0091 (AC-1).
describe('OrderLine', () => {
  const order = (dropoffArea?: string | null) =>
    ({
      id: 'cmx6u22gz000mnpz3m7tz8n38',
      pickupBusinessName: 'Ταβέρνα Αλκυόνη',
      dropoffArea,
    } as Order);

  it('says "Restaurant → Area, #code"', () => {
    expect(orderLineOf(order('Κέντρο'))).toBe(
      'Ταβέρνα Αλκυόνη → Κέντρο, #tz8n38',
    );
  });

  it.each([undefined, null, '', '   '])(
    'leaves a missing area (%j) out, with no arrow',
    area => {
      expect(orderLineOf(order(area))).toBe('Ταβέρνα Αλκυόνη, #tz8n38');
    },
  );

  it('draws the words it is given', () => {
    render(<OrderLine text="From Earnings" />);

    expect(screen.getByText('From Earnings')).toBeTruthy();
    expect(
      screen.getByTestId('phosphor-react-native-package-regular'),
    ).toBeTruthy();
  });
});
