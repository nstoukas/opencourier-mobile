import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { setAppLocale } from '@app/utilities/locale';
import type { ChatMessage } from '@app/services/chat/chatService';
import type { OutgoingChat } from '@app/services/chat/chatOutgoing';
import { ChatRow } from './ChatRow';

// Spec 0092 (AC-8, AC-9): one line of the conversation.
const message = (over: Partial<ChatMessage>): ChatMessage => ({
  id: 'm-1',
  senderKind: 'DISPATCH',
  senderName: 'Dispatch',
  body: 'The door is at the side.',
  deliveryId: null,
  orderReference: null,
  // 14:05 in Greece.
  createdAt: '2026-11-20T12:05:00.000Z',
  ...over,
});

const unsent = (over: Partial<OutgoingChat> = {}): OutgoingChat => ({
  clientMessageId: 'x-1',
  body: 'On my way',
  deliveryId: null,
  state: 'sending',
  ...over,
});

const onRetry = jest.fn();
const showMessage = (over: Partial<ChatMessage> = {}) =>
  render(
    <ChatRow
      row={{ kind: 'message', key: 'm-1', message: message(over) }}
      onRetry={onRetry}
    />,
  );
const showUnsent = (item: OutgoingChat) =>
  render(
    <ChatRow
      row={{ kind: 'outgoing', key: item.clientMessageId, item }}
      onRetry={onRetry}
    />,
  );

describe('ChatRow', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('the day line', () => {
    let now: jest.SpyInstance;

    beforeEach(() => {
      // 00:30 on 21 November in Greece, still the 20th in UTC.
      now = jest
        .spyOn(Date, 'now')
        .mockReturnValue(Date.parse('2026-11-20T22:30:00Z'));
    });
    afterEach(async () => {
      now.mockRestore();
      setAppLocale('en');
      await act(async () => {
        await i18n.changeLanguage('en');
      });
    });

    it.each([
      ['2026-11-21', 'Today'],
      ['2026-11-20', 'Yesterday'],
      ['2026-11-19', 'Thursday 19 Nov'],
    ])("%s reads %s, by the co-op's day", (date, words) => {
      render(
        <ChatRow row={{ kind: 'day', key: date, date }} onRetry={onRetry} />,
      );
      expect(screen.getByRole('header').props.children).toBe(words);
    });
  });

  it("dispatch's message: Dispatch and the time on the co-op's clock over the words", () => {
    showMessage();

    expect(screen.getByText('Dispatch · 14:05')).toBeTruthy();
    expect(screen.getByText('The door is at the side.')).toBeTruthy();
  });

  it('adds the order it is about', () => {
    showMessage({ orderReference: '4821' });
    expect(
      screen.getByText('Dispatch · 14:05 · About order #4821'),
    ).toBeTruthy();
  });

  it("the rider's own: time, order and read, never Dispatch", () => {
    showMessage({
      senderKind: 'COURIER',
      senderName: null,
      orderReference: '4821',
      readByDispatch: true,
    });
    expect(screen.getByText('14:05 · About order #4821 · read')).toBeTruthy();
  });

  it('says nothing of reading while dispatch has not read it', () => {
    showMessage({ senderKind: 'COURIER', readByDispatch: false });
    expect(screen.getByText('14:05')).toBeTruthy();
    expect(screen.queryByText(/read/)).toBeNull();
  });

  it('a system line is one line with its time', () => {
    showMessage({ senderKind: 'SYSTEM', body: 'Order taken back.' });

    expect(screen.getByText('14:05 · Order taken back.')).toBeTruthy();
    expect(screen.queryByTestId('chat-message-m-1')).toBeNull();
    expect(screen.queryByText(/Dispatch/)).toBeNull();
  });

  describe('not stored yet', () => {
    it('says it is sending, with no order line and nothing to press', () => {
      showUnsent(unsent({ deliveryId: 'del-1' }));

      expect(screen.getByText('Sending…')).toBeTruthy();
      expect(screen.getByText('On my way')).toBeTruthy();
      expect(screen.queryByText(/About order/)).toBeNull();
      expect(screen.queryByRole('button')).toBeNull();
    });

    it("failed: the server's sentence and a button to try again", () => {
      const item = unsent({ state: 'failed', refusal: 'Too many messages.' });
      showUnsent(item);

      expect(screen.queryByText('Sending…')).toBeNull();
      expect(screen.getByText('Too many messages.')).toBeTruthy();
      fireEvent.press(screen.getByText('Not sent, tap to retry'));
      // The very message, so its id is kept.
      expect(onRetry).toHaveBeenCalledWith(item);
    });

    it('failed with no answer: no sentence, only the button', () => {
      showUnsent(unsent({ state: 'failed' }));

      expect(screen.getByTestId('chat-retry-x-1')).toBeTruthy();
      expect(screen.getByRole('button')).toBeTruthy();
    });

    it('when the order is no longer theirs, offers to send without it', () => {
      showUnsent(unsent({ state: 'failed', tagDropped: true }));

      expect(
        screen.getByText('Not sent, tap to send it without the order'),
      ).toBeTruthy();
      expect(screen.queryByText('Not sent, tap to retry')).toBeNull();
    });
  });
});
