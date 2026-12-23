import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import '@app/localization/i18n';
import {
  useHowItWorks,
  useReviewRequests,
  useSettingChanges,
  useWithdrawReviewRequest,
} from '@app/hooks/useReviewRequests';
import { REVIEW_SEEN_KEY } from '@app/services/reviewSeen';
import { HowItWorks } from './HowItWorks';

// The query hooks are stand ins; the phone's own list of read answers is the real one.
jest.mock('@app/hooks/useReviewRequests', () => ({
  useHowItWorks: jest.fn(),
  useReviewRequests: jest.fn(),
  useSettingChanges: jest.fn(),
  useWithdrawReviewRequest: jest.fn(),
  isNewAnswer: jest.requireActual('@app/hooks/useReviewRequests').isNewAnswer,
}));
jest.mock('@app/services/reviewNotice', () => ({
  clearReviewNotice: jest.fn(),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useFocusEffect: jest.fn(),
}));

// Spec 0089 (AC-19): an answer is never marked as read without being shown.
describe('HowItWorks: a new answer and the folded requests', () => {
  const answer = (id: string) => ({
    id,
    topic: 'PAY',
    note: `Note ${id}`,
    status: 'ANSWERED',
    createdAt: '2026-11-18T10:00:00Z',
    dueAt: '2026-12-02T10:00:00Z',
    overdue: false,
    outcome: 'STANDS',
    answer: `Answer ${id}`,
    answeredAt: '2026-11-19T09:00:00Z',
    withdrawnAt: null,
    correctionCents: null,
    correctionCurrency: null,
    delivery: null,
  });
  const answers = (...ids: string[]) =>
    (useReviewRequests as jest.Mock).mockReturnValue({
      data: { pages: [{ data: ids.map(answer) }] },
      hasNextPage: false,
    });
  const screenEl = () => (
    <HowItWorks navigation={{ goBack: jest.fn() } as any} route={{} as any} />
  );
  const part = () => screen.getByTestId('how_your_reviews');
  const isOpen = () => part().props.accessibilityState.expanded;

  beforeEach(() => {
    (useHowItWorks as jest.Mock).mockReturnValue({ data: undefined });
    (useSettingChanges as jest.Mock).mockReturnValue({
      data: { pages: [] },
      hasNextPage: false,
    });
    (useWithdrawReviewRequest as jest.Mock).mockReturnValue({
      confirmWithdraw: jest.fn(),
      isPending: false,
    });
  });

  // The first test of the file: the list has not been read from the phone yet.
  it('before the read list has loaded nothing is called new and nothing opens', async () => {
    let finishRead: (raw: string) => void = () => {};
    jest.spyOn(AsyncStorage, 'getItem').mockImplementation(key => {
      expect(key).toBe(REVIEW_SEEN_KEY);
      return new Promise(resolve => (finishRead = resolve));
    });
    answers('a1', 'a2');

    render(screenEl());

    expect(isOpen()).toBe(false);
    expect(screen.queryByText('New answer')).toBeNull();
    fireEvent.press(part());
    expect(screen.queryByText('New answer')).toBeNull();
    fireEvent.press(part());

    await act(async () => {
      finishRead(JSON.stringify(['a1']));
    });

    expect(isOpen()).toBe(true);
    // Only a2 has not been read.
    expect(screen.getAllByText('New answer')).toHaveLength(1);
  });

  it('folded by hand, the part opens again when a further answer arrives', () => {
    answers('a2');
    const view = render(screenEl());
    expect(isOpen()).toBe(true);

    fireEvent.press(part());
    expect(isOpen()).toBe(false);
    // The same answer again (a refetch) leaves it folded, with the words on its title.
    view.rerender(screenEl());
    expect(isOpen()).toBe(false);
    expect(screen.getByText('New answer')).toBeTruthy();

    answers('a3', 'a2');
    view.rerender(screenEl());

    expect(isOpen()).toBe(true);
    expect(screen.getByText('Answer a3')).toBeTruthy();
  });
});
