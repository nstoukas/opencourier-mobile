import React from 'react';
import { cleanup, render, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import '@app/localization/i18n';
import { OrderStatus } from '@app/types/enums';
import { hasReachedStep } from '@app/utilities/jobSteps';
import { RefusedSteps } from '@app/components/RefusedSteps/RefusedSteps';
import {
  addJobSteps,
  classifyAnswer,
  flushOutbox,
  getOutboxItems,
  resetOutboxForTests,
} from './jobStepOutbox';

// Spec 0055 (AC-11): steps tapped before the rider's phone died that reach the
// server after dispatch already marked the delivery DROPPED_OFF settle silently
// and never show a refusal card.
describe('jobStepOutbox after admin finish (spec 0055, AC-11)', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    resetOutboxForTests();
    await AsyncStorage.clear();
  });

  afterEach(() => {
    // Unmount before resetting the external store so no listener lingers (row 158).
    cleanup();
    resetOutboxForTests();
  });

  it('hasReachedStep and classifyAnswer treat DROPPED_OFF as done for arrived_at_dropoff and delivered', () => {
    expect(hasReachedStep(OrderStatus.dropped_off, 'arrived_at_dropoff')).toBe(
      true,
    );
    expect(hasReachedStep(OrderStatus.dropped_off, 'delivered')).toBe(true);

    expect(
      classifyAnswer('arrived_at_dropoff', {
        kind: 'delivery',
        status: OrderStatus.dropped_off,
      }),
    ).toBe('sent');
    expect(
      classifyAnswer('delivered', {
        kind: 'delivery',
        status: OrderStatus.dropped_off,
      }),
    ).toBe('sent');
  });

  it('flushing queued arrived_at_dropoff and delivered steps when the server answers DROPPED_OFF shows no refusal card', async () => {
    await addJobSteps([
      {
        courierId: 'rider-1',
        deliveryId: 'del-admin-finished-1',
        step: 'arrived_at_dropoff',
        tappedAt: 1000,
        restaurantName: 'Volos Kitchen',
      },
      {
        courierId: 'rider-1',
        deliveryId: 'del-admin-finished-1',
        step: 'delivered',
        tappedAt: 2000,
        restaurantName: 'Volos Kitchen',
      },
    ]);

    const settled: Array<{ step: string; outcome: string }> = [];
    // The backend saves each late step as a failed row and answers with the
    // delivery at its current status, DROPPED_OFF.
    await flushOutbox(
      'rider-1',
      async () => ({
        kind: 'delivery',
        status: OrderStatus.dropped_off,
      }),
      (item, outcome) => {
        settled.push({ step: item.step, outcome });
      },
    );

    expect(settled).toEqual([
      { step: 'arrived_at_dropoff', outcome: 'sent' },
      { step: 'delivered', outcome: 'sent' },
    ]);
    // Both steps were removed as sent; nothing is left as refused.
    expect(getOutboxItems()).toEqual([]);

    const { toJSON } = render(<RefusedSteps courierId="rider-1" />);
    expect(toJSON()).toBeNull();
    expect(screen.queryByText(/Volos Kitchen/)).toBeNull();
  });

  it('still shows a refusal card when the server answers CANCELED instead of DROPPED_OFF', async () => {
    await addJobSteps([
      {
        courierId: 'rider-1',
        deliveryId: 'del-canceled-1',
        step: 'arrived_at_dropoff',
        tappedAt: 1000,
        restaurantName: 'Volos Kitchen',
      },
      {
        courierId: 'rider-1',
        deliveryId: 'del-canceled-1',
        step: 'delivered',
        tappedAt: 2000,
        restaurantName: 'Volos Kitchen',
      },
    ]);

    await flushOutbox('rider-1', async () => ({
      kind: 'delivery',
      status: OrderStatus.canceled,
    }));

    expect(getOutboxItems().every(i => i.state === 'refused')).toBe(true);

    render(<RefusedSteps courierId="rider-1" />);
    expect(
      screen.getByText(
        /Volos Kitchen:.*was not accepted by the co-op\. Call the co-op\./,
      ),
    ).toBeTruthy();
  });
});
