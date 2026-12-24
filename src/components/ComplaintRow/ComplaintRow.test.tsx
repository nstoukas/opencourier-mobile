import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import '@app/localization/i18n';
import { Complaint } from '@app/types/types';
import { ComplaintRow } from './ComplaintRow';

// Spec 0092 (AC-14): who it is about, the restaurant and day, and its state in words.
const complaint = (over: Partial<Complaint> = {}): Complaint => ({
  id: 'c-1',
  role: 'ABOUT_YOU',
  delivery: {
    id: 'del-1',
    pickupName: 'Pizza Bistro',
    createdAt: '2026-11-20T10:00:00.000Z',
  },
  filedBy: 'RESTAURANT',
  about: 'RIDER',
  category: 'LATE',
  text: 'Courier arrived 40 minutes late.',
  hasPhoto: false,
  status: 'AWAITING_REPLY',
  createdAt: '2026-11-20T11:00:00.000Z',
  riderReply: null,
  repliedAt: null,
  replyEnteredForRider: false,
  finding: null,
  outcome: null,
  decidedAt: null,
  withdrawnReason: null,
  withdrawnAt: null,
  ...over,
});

describe('ComplaintRow', () => {
  const onPress = jest.fn();

  it.each([
    [{}, 'Needs your reply'],
    [{ status: 'OPEN' as const }, 'With the co-op'],
    [{ status: 'DECIDED' as const, finding: 'UPHELD' as const }, 'Outcome'],
    [{ status: 'WITHDRAWN' as const }, 'Withdrawn'],
  ])('%j says who, the job and "%s"', (over, state) => {
    render(<ComplaintRow complaint={complaint(over)} onPress={onPress} />);

    expect(screen.getByText('About you, from the restaurant')).toBeTruthy();
    expect(screen.getByText('Pizza Bistro, 20 Nov')).toBeTruthy();
    expect(screen.getByText(state)).toBeTruthy();
    expect(
      screen.getByLabelText(
        `About you, from the restaurant, Pizza Bistro, 20 Nov, ${state}`,
      ),
    ).toBeTruthy();
  });

  it('shows no finding and none of the words of the complaint', () => {
    render(
      <ComplaintRow
        complaint={complaint({
          status: 'DECIDED',
          finding: 'UPHELD',
          outcome: 'Twice at the wrong door.',
        })}
        onPress={onPress}
      />,
    );

    expect(screen.queryByText('Upheld')).toBeNull();
    expect(screen.queryByText('Twice at the wrong door.')).toBeNull();
    expect(screen.queryByText('Courier arrived 40 minutes late.')).toBeNull();
  });

  // Row 403: the list is newest filed first, so the row prints the day it was filed.
  it('prints the day the complaint was filed, not the day of the order', () => {
    render(
      <ComplaintRow
        complaint={complaint({
          delivery: {
            id: 'del-1',
            pickupName: 'Pizza Bistro',
            createdAt: '2026-11-02T10:00:00.000Z',
          },
          createdAt: '2026-11-20T11:00:00.000Z',
        })}
        onPress={onPress}
      />,
    );

    expect(screen.getByText('Pizza Bistro, 20 Nov')).toBeTruthy();
    expect(screen.queryByText(/2 Nov/)).toBeNull();
  });

  it('opens on a tap', () => {
    render(<ComplaintRow complaint={complaint()} onPress={onPress} />);

    fireEvent.press(screen.getByRole('button'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
