import type { ChatMessage } from '@app/services/chat/chatService';
import type { OutgoingChat } from '@app/services/chat/chatOutgoing';
import { coopDate } from '@app/utilities/timeWorked';

// One line of the conversation, whatever it is.
export type ChatListRow =
  | { kind: 'day'; key: string; date: string }
  | { kind: 'message'; key: string; message: ChatMessage }
  | { kind: 'outgoing'; key: string; item: OutgoingChat };

// Spec 0092 (AC-8): the messages under a line for each day of the co-op's clock, then the rider's own that are not
// stored yet. A message is matched by the id the phone gave it, so the same one never shows twice.
export const chatRows = (
  messages: ChatMessage[],
  outgoing: OutgoingChat[],
  now: number,
): ChatListRow[] => {
  const stored = new Set(messages.map(message => message.clientMessageId));
  const waiting = outgoing.filter(item => !stored.has(item.clientMessageId));
  const rows: ChatListRow[] = [];
  let lastDay = '';
  const startDay = (date: string) => {
    if (date !== lastDay) {
      rows.push({ kind: 'day', key: `day-${date}`, date });
      lastDay = date;
    }
  };
  messages.forEach(message => {
    startDay(coopDate(Date.parse(message.createdAt)));
    rows.push({ kind: 'message', key: message.id, message });
  });
  if (waiting.length > 0) {
    // Never before the last message's day: the phone's clock can be behind the server's.
    const today = coopDate(now);
    startDay(lastDay > today ? lastDay : today);
  }
  waiting.forEach(item =>
    rows.push({ kind: 'outgoing', key: item.clientMessageId, item }),
  );
  return rows;
};
