import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { OrderStatus } from '@app/types/enums';
import { Order, RemovalRequest, SplitRequest } from '@app/types/types';
import { JobFooter } from './JobFooter';

jest.mock('@app/hooks/useOrder', () => () => ({
  imHere: jest.fn().mockResolvedValue(true),
  pickedUp: jest.fn().mockResolvedValue(true),
  delivered: jest.fn().mockResolvedValue(true),
}));

// Spec 0078 (AC-7), decision 46.60: on a job's card, "Dispatch said no" for a removal or a split request
// whose words the co-op erased says "(text erased)" in place of dispatch's sentence, and the line no
// longer opens on a tap (there is nothing to read). A sentence that is kept opens as before.
describe("JobFooter: dispatch's erased sentence (spec 0078, AC-7)", () => {
  const ERASED_AT = '2026-12-01T03:40:00.000Z';
  let alertSpy: jest.SpyInstance;

  const removal = (overrides: Partial<RemovalRequest> = {}): Order =>
    ({
      id: 'del-removal',
      status: OrderStatus.dispatched,
      pickupBusinessName: 'Acropolis Grill',
      handBackUntilOnPhone: Date.now() - 60_000,
      removalRequest: {
        id: 'req-1',
        status: 'DECLINED',
        label: 'Breakdown',
        paid: true,
        decisionNote: null,
        createdAt: '2024-11-09T10:00:00Z',
        ...overrides,
      },
    } as unknown as Order);

  const split = (overrides: Partial<SplitRequest> = {}): Order =>
    ({
      id: 'del-split',
      status: OrderStatus.courier_arrived_at_pickup_location,
      pickupBusinessName: 'Volos Test Kitchen',
      splitRequest: {
        id: 'split-1',
        deliveryId: 'del-split',
        status: 'REFUSED',
        proposedLegs: [{ boxSize: 'LARGE' }, { boxSize: 'SMALL' }],
        finalLegs: null,
        createdAt: '2024-11-21T12:00:00.000Z',
        leaveFrom: '2024-11-21T12:10:00.000Z',
        adminNote: null,
        ...overrides,
      },
    } as unknown as Order);

  beforeEach(() => {
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });

  afterEach(async () => {
    alertSpy.mockRestore();
    if (i18n.language !== 'en') {
      await act(async () => {
        await i18n.changeLanguage('en');
      });
    }
  });

  describe('a refused removal request', () => {
    it('an erased sentence reads "Dispatch said no: (text erased)" and a tap opens nothing', () => {
      render(
        <JobFooter
          order={removal({ decisionNote: '', textErasedAt: ERASED_AT })}
        />,
      );

      expect(screen.getByText('Dispatch said no: (text erased)')).toBeTruthy();
      fireEvent.press(screen.getByTestId('job-removal-declined'));
      expect(alertSpy).not.toHaveBeenCalled();
    });

    it('even with a stray sentence beside the erase date, the old words are never shown', () => {
      render(
        <JobFooter
          order={removal({
            decisionNote: 'Mechanic is on the way',
            textErasedAt: ERASED_AT,
          })}
        />,
      );

      expect(screen.queryByText(/Mechanic/)).toBeNull();
      expect(screen.getByText('Dispatch said no: (text erased)')).toBeTruthy();
      fireEvent.press(screen.getByTestId('job-removal-declined'));
      expect(alertSpy).not.toHaveBeenCalled();
    });

    it('in Greek it reads «(το κείμενο διαγράφηκε)»', async () => {
      await act(async () => {
        await i18n.changeLanguage('el');
      });
      render(
        <JobFooter
          order={removal({ decisionNote: null, textErasedAt: ERASED_AT })}
        />,
      );

      expect(
        screen.getByText('Ο συντονισμός είπε όχι: (το κείμενο διαγράφηκε)'),
      ).toBeTruthy();
    });

    it('a kept sentence still opens on a tap (an older server sends no textErasedAt)', () => {
      render(
        <JobFooter
          order={removal({ decisionNote: 'Mechanic is on the way' })}
        />,
      );

      fireEvent.press(screen.getByTestId('job-removal-declined'));
      expect(alertSpy).toHaveBeenCalledWith(
        i18n.t('translations:removal_declined_full_title'),
        'Mechanic is on the way',
      );
    });

    // Review fix (ea9d76a): a line with nothing to open gets two lines for the whole sentence; one that opens stays one.
    describe('how many lines it may take', () => {
      it('an erased sentence cannot be opened, so the line allows two lines', () => {
        render(
          <JobFooter
            order={removal({
              decisionNote: 'Mechanic is on the way',
              textErasedAt: ERASED_AT,
            })}
          />,
        );

        expect(
          screen.getByText('Dispatch said no: (text erased)').props
            .numberOfLines,
        ).toBe(2);
      });

      it('with no sentence at all the line also allows two lines', () => {
        render(<JobFooter order={removal({ decisionNote: null })} />);

        expect(
          screen.getByText(i18n.t('translations:removal_declined')).props
            .numberOfLines,
        ).toBe(2);
      });

      it('a kept sentence opens on a tap, so its line stays at one', () => {
        render(
          <JobFooter
            order={removal({ decisionNote: 'Mechanic is on the way' })}
          />,
        );

        expect(
          screen.getByText(/Mechanic is on the way/).props.numberOfLines,
        ).toBe(1);
      });
    });
  });

  describe('a refused split request', () => {
    it('an erased sentence reads "Dispatch: (text erased)" and a tap opens nothing', () => {
      render(
        <JobFooter order={split({ adminNote: '', textErasedAt: ERASED_AT })} />,
      );

      expect(screen.getByText('Dispatch: (text erased)')).toBeTruthy();
      // Not "it fits one box": dispatch did write something.
      expect(screen.queryByText('Dispatch: it fits one box')).toBeNull();
      fireEvent.press(screen.getByTestId('job-split-refused'));
      expect(alertSpy).not.toHaveBeenCalled();
    });

    it('in Greek it reads «(το κείμενο διαγράφηκε)»', async () => {
      await act(async () => {
        await i18n.changeLanguage('el');
      });
      render(
        <JobFooter
          order={split({ adminNote: null, textErasedAt: ERASED_AT })}
        />,
      );

      expect(
        screen.getByText('Συντονισμός: (το κείμενο διαγράφηκε)'),
      ).toBeTruthy();
    });

    it('a kept sentence still opens on a tap', () => {
      render(
        <JobFooter
          order={split({
            adminNote: 'Turn the platter sideways',
            textErasedAt: null,
          })}
        />,
      );

      fireEvent.press(screen.getByTestId('job-split-refused'));
      expect(alertSpy).toHaveBeenCalledWith(
        i18n.t('translations:split_refused_title'),
        'Turn the platter sideways',
      );
    });

    // Review fix (ea9d76a): the split's line used to be one line whatever it held.
    describe('how many lines it may take', () => {
      it('an erased sentence cannot be opened, so the line allows two lines', () => {
        render(
          <JobFooter
            order={split({
              adminNote: 'Turn the platter sideways',
              textErasedAt: ERASED_AT,
            })}
          />,
        );

        expect(
          screen.getByText('Dispatch: (text erased)').props.numberOfLines,
        ).toBe(2);
      });

      it('with no sentence at all the line also allows two lines', () => {
        render(<JobFooter order={split({ adminNote: null })} />);

        expect(
          screen.getByText(i18n.t('translations:split_refused')).props
            .numberOfLines,
        ).toBe(2);
      });

      it('a kept sentence opens on a tap, so its line stays at one', () => {
        render(
          <JobFooter
            order={split({
              adminNote: 'Turn the platter sideways',
              textErasedAt: null,
            })}
          />,
        );

        expect(
          screen.getByText(/Turn the platter sideways/).props.numberOfLines,
        ).toBe(1);
      });
    });
  });
});
