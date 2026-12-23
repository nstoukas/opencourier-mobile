import { Complaint, ComplaintAbout, ComplaintCategory } from '@app/types/types';
import { caseWords } from '@app/utilities/caseWords';
import { shortDayLabel } from '@app/utilities/dateLabels';
import { coopDate } from '@app/utilities/timeWorked';

// Spec 0052 (AC-1): the fixed list of categories for each `about`, in the order the form shows them. A
// copy of the backend's COMPLAINT_CATEGORIES (`src/domains/complaint/complaint-rules.ts`), which must stay
// the same: the server refuses a category that does not fit (400).
export const COMPLAINT_CATEGORIES: Record<
  ComplaintAbout,
  readonly ComplaintCategory[]
> = {
  RESTAURANT: [
    'LONG_WAIT',
    'FOOD_NOT_READY',
    'UNSAFE_PACKAGING',
    'RUDE_STAFF',
    'OTHER',
  ],
  CUSTOMER: ['ABUSE_OR_THREAT', 'UNSAFE_ADDRESS', 'NOT_ANSWERING', 'OTHER'],
  RIDER: ['LATE', 'RUDE', 'FOOD_DAMAGED', 'OTHER'],
};

// The backend keeps a complaint, a reply and a decision's note to 1000 characters each.
export const COMPLAINT_TEXT_MAX_LENGTH = 1000;

// The translation key of a category's words. A code the app does not know (a newer server) reads
// "Other" rather than showing the raw code.
export const complaintCategoryKey = (category: string): string =>
  `translations:complaint_category_${category}`;

// Spec 0075 (row 267): the translation key of a decision's finding (No fault, Upheld, Unclear). The
// screen falls back to "Outcome" for a code the app does not know (a newer server).
export const complaintFindingKey = (finding: string): string =>
  `translations:complaint_finding_${finding}`;

// Spec 0078 (AC-7): each text of a complaint, or that it was erased, or null for nothing to show. The server says that
// a complaint's words were erased, not which ones there had been. So "(text erased)" stands only where there surely
// were some: the complaint itself, a reply that has a date, the note of an upheld complaint, a decision from before
// findings (which was all text) and the reason of a withdrawal. A "No fault" note may never have existed.
// `outcome` and `withdrawnReason` answer for every erased complaint, whatever its status: the caller shows each only
// for a decided or a withdrawn complaint, as Complaints.tsx does.
export const complaintWords = (complaint: Complaint) => {
  const { textErasedAt, finding } = complaint;
  const noteWasSure = !finding || finding === 'UPHELD';
  return {
    text: caseWords(complaint.text, textErasedAt),
    reply: caseWords(
      complaint.riderReply,
      complaint.repliedAt ? textErasedAt : null,
    ),
    outcome: caseWords(complaint.outcome, noteWasSure ? textErasedAt : null),
    withdrawnReason: caseWords(complaint.withdrawnReason, textErasedAt),
    // The photo goes with the words, and an erased complaint is closed, so it takes no reply.
    hasPhoto: complaint.hasPhoto && !textErasedAt,
    waitsForReply:
      complaint.status === 'AWAITING_REPLY' &&
      complaint.role === 'ABOUT_YOU' &&
      !textErasedAt,
  };
};

// Who wrote it about whom, as a translation key. The filer of a complaint about the rider is only "the restaurant"
// or "the co-op", never a person's name (spec 0052, AC-4): the server sends none.
export const complaintWhoKey = (complaint: Complaint): string => {
  if (complaint.role === 'ABOUT_YOU') {
    return complaint.filedBy === 'RESTAURANT'
      ? 'translations:complaint_about_you_restaurant'
      : 'translations:complaint_about_you_coop';
  }
  return complaint.about === 'CUSTOMER'
    ? 'translations:complaint_yours_customer'
    : 'translations:complaint_yours_restaurant';
};

// "21 Dec", on the co-op's clock.
export const complaintDay = (iso: string): string =>
  shortDayLabel(coopDate(Date.parse(iso)));

export type ComplaintState = 'reply' | 'open' | 'decided' | 'withdrawn';

// Spec 0092 (AC-14): where a complaint stands, for the rider who reads it.
export const complaintStateOf = (complaint: Complaint): ComplaintState => {
  if (complaint.status === 'DECIDED') {
    return 'decided';
  }
  if (complaint.status === 'WITHDRAWN') {
    return 'withdrawn';
  }
  return complaintWords(complaint).waitsForReply ? 'reply' : 'open';
};

export const COMPLAINT_STATE_KEYS: Record<ComplaintState, string> = {
  reply: 'translations:complaint_state_reply',
  open: 'translations:complaint_state_open',
  decided: 'translations:complaint_outcome',
  withdrawn: 'translations:complaint_state_withdrawn',
};

// Those that wait for the rider's reply first; the rest as the server sends them, newest first.
export const repliesFirst = (complaints: Complaint[]): Complaint[] => {
  const waits = (complaint: Complaint) =>
    complaintStateOf(complaint) === 'reply';
  return [
    ...complaints.filter(waits),
    ...complaints.filter(complaint => !waits(complaint)),
  ];
};
