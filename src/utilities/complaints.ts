import { Complaint, ComplaintAbout, ComplaintCategory } from '@app/types/types';
import { caseWords } from '@app/utilities/caseWords';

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
