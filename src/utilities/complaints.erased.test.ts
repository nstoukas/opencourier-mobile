import { Complaint } from '@app/types/types';
import { complaintWords } from './complaints';

// Spec 0078 (AC-7), decisions 46.50 and 46.60: the server says that a complaint's words were erased, not
// which ones there had been. So "(text erased)" stands only where there surely were words: the complaint
// itself, a reply that has a reply date, the note of an upheld complaint, an old decision (only text) and
// the reason of a withdrawal. A "No fault" note may never have existed, so it gets nothing.
describe('complaintWords (spec 0078, AC-7, decision 46.60)', () => {
  const ERASED_AT = '2026-12-01T03:40:00.000Z';

  const complaint = (overrides: Partial<Complaint> = {}): Complaint => ({
    id: 'comp-1',
    role: 'ABOUT_YOU',
    delivery: {
      id: 'del-1',
      pickupName: 'Pizza Bistro',
      createdAt: '2024-10-20T10:00:00.000Z',
    },
    filedBy: 'RESTAURANT',
    about: 'RIDER',
    category: 'LATE',
    text: 'Courier arrived 40 minutes late.',
    hasPhoto: false,
    status: 'DECIDED',
    createdAt: '2024-10-20T11:00:00.000Z',
    riderReply: null,
    repliedAt: null,
    replyEnteredForRider: false,
    finding: null,
    outcome: null,
    decidedAt: '2024-10-25T11:00:00.000Z',
    withdrawnReason: null,
    withdrawnAt: null,
    ...overrides,
  });

  const erased = (overrides: Partial<Complaint> = {}): Complaint =>
    complaint({
      text: '',
      riderReply: null,
      outcome: null,
      withdrawnReason: null,
      textErasedAt: ERASED_AT,
      ...overrides,
    });

  const ERASED = { text: '', erased: true };

  describe('an erased complaint', () => {
    it('the complaint itself reads as erased', () => {
      expect(complaintWords(erased()).text).toEqual(ERASED);
    });

    it('a reply with a reply date reads as erased, whether the server sends it null or empty', () => {
      const repliedAt = '2024-10-21T09:00:00.000Z';
      expect(complaintWords(erased({ repliedAt })).reply).toEqual(ERASED);
      expect(
        complaintWords(erased({ repliedAt, riderReply: '' })).reply,
      ).toEqual(ERASED);
    });

    it('no reply date: there was no reply, so no erased line', () => {
      expect(complaintWords(erased({ repliedAt: null })).reply).toBeNull();
    });

    it('the note of an upheld complaint reads as erased', () => {
      expect(complaintWords(erased({ finding: 'UPHELD' })).outcome).toEqual(
        ERASED,
      );
    });

    it('an old decision, made before findings (only text), reads as erased', () => {
      expect(complaintWords(erased({ finding: null })).outcome).toEqual(ERASED);
    });

    it('a "No fault" decision gets no erased line for its note (decision 46.60)', () => {
      expect(
        complaintWords(erased({ finding: 'NO_FAULT' })).outcome,
      ).toBeNull();
      expect(
        complaintWords(erased({ finding: 'NO_FAULT', outcome: '' })).outcome,
      ).toBeNull();
    });

    it('an "Unclear" decision, whose note may also be blank, gets no erased line either', () => {
      expect(complaintWords(erased({ finding: 'UNCLEAR' })).outcome).toBeNull();
    });

    it('the reason of a withdrawal reads as erased', () => {
      const withdrawn = erased({
        status: 'WITHDRAWN',
        decidedAt: null,
        withdrawnAt: '2024-10-22T09:00:00.000Z',
      });
      expect(complaintWords(withdrawn).withdrawnReason).toEqual(ERASED);
    });

    it('the photo line is gone once erased', () => {
      expect(complaintWords(erased({ hasPhoto: true })).hasPhoto).toBe(false);
    });

    it('takes no reply (an erased complaint is closed)', () => {
      expect(
        complaintWords(erased({ status: 'AWAITING_REPLY' })).waitsForReply,
      ).toBe(false);
    });
  });

  describe('a complaint whose words are kept', () => {
    it('shows its words, reply, note, reason and photo as before', () => {
      const kept = complaint({
        role: 'FILED_BY_YOU',
        hasPhoto: true,
        riderReply: 'Traffic on Iolkou.',
        repliedAt: '2024-10-21T09:00:00.000Z',
        finding: 'NO_FAULT',
        outcome: 'Road works, nobody at fault.',
        withdrawnReason: 'Filed twice',
      });
      const words = complaintWords(kept);
      expect(words.text).toEqual({
        text: 'Courier arrived 40 minutes late.',
        erased: false,
      });
      expect(words.reply).toEqual({
        text: 'Traffic on Iolkou.',
        erased: false,
      });
      expect(words.outcome).toEqual({
        text: 'Road works, nobody at fault.',
        erased: false,
      });
      expect(words.withdrawnReason).toEqual({
        text: 'Filed twice',
        erased: false,
      });
      expect(words.hasPhoto).toBe(true);
    });

    it('an older server that sends no textErasedAt field changes nothing', () => {
      const older = complaint({ hasPhoto: true, status: 'AWAITING_REPLY' });
      delete (older as Partial<Complaint>).textErasedAt;
      const words = complaintWords(older);
      expect(words.text).toEqual({
        text: 'Courier arrived 40 minutes late.',
        erased: false,
      });
      expect(words.hasPhoto).toBe(true);
      expect(words.waitsForReply).toBe(true);
      // Nothing written there: nothing shown, never "(text erased)".
      expect(words.reply).toBeNull();
      expect(words.outcome).toBeNull();
      expect(words.withdrawnReason).toBeNull();
    });
  });
});
