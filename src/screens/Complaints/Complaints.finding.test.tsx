import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import i18n from '@app/localization/i18n';
import { Complaints } from './Complaints';
import { useComplaints, useReplyToComplaint } from '@app/hooks/useComplaints';
import { Complaint } from '@app/types/types';

jest.mock('@app/hooks/useComplaints', () => ({
  useComplaints: jest.fn(),
  useReplyToComplaint: jest.fn(),
}));

jest.mock('@app/services/complaintNotice', () => ({
  clearComplaintNotice: jest.fn(),
}));

// Row 267, spec 0075 (AC-7) and the review's ruling: on the Complaints screen a decided complaint shows
// its finding's word in the rider's language in place of "Outcome", with the note under it when there is
// one; an old decision (no finding) keeps "Outcome" over its text; a code the app does not know reads
// "Outcome", never the raw code. Every word is pinned literally, in English and in Greek.

const WORDS = {
  en: {
    NO_FAULT: 'No fault',
    UPHELD: 'Upheld',
    UNCLEAR: 'Unclear',
    outcome: 'Outcome',
  },
  el: {
    NO_FAULT: 'Χωρίς υπαιτιότητα',
    UPHELD: 'Βάσιμη',
    UNCLEAR: 'Αδιευκρίνιστη',
    outcome: 'Αποτέλεσμα',
  },
} as const;

type Lang = keyof typeof WORDS;
const FINDINGS = ['NO_FAULT', 'UPHELD', 'UNCLEAR'] as const;
const LANGS: Lang[] = ['en', 'el'];

const navigation: any = {
  toggleDrawer: jest.fn(),
  addListener: jest.fn(() => jest.fn()),
};

const decidedAboutYou: Complaint = {
  id: 'about-1',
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
  status: 'DECIDED',
  createdAt: '2026-11-20T11:00:00.000Z',
  riderReply: 'Roadworks on Iasonos.',
  repliedAt: '2026-11-20T12:00:00.000Z',
  replyEnteredForRider: false,
  finding: 'NO_FAULT',
  outcome: null,
  decidedAt: '2026-11-21T16:00:00.000Z',
  withdrawnReason: null,
  withdrawnAt: null,
};

const decidedFiledByYou: Complaint = {
  ...decidedAboutYou,
  id: 'filed-1',
  role: 'FILED_BY_YOU',
  filedBy: 'RIDER',
  about: 'CUSTOMER',
  category: 'ABUSE_OR_THREAT',
  text: 'Customer threatened me at the door.',
  riderReply: null,
  repliedAt: null,
};

const showList = (list: Complaint[]) => {
  (useComplaints as jest.Mock).mockReturnValue({
    data: { pages: [{ data: list }] },
    isLoading: false,
    isError: false,
    hasNextPage: false,
    refetch: jest.fn().mockResolvedValue(undefined),
    fetchNextPage: jest.fn(),
  });
};

const renderIn = async (lang: Lang, list: Complaint[]) => {
  showList(list);
  await act(async () => {
    await i18n.changeLanguage(lang);
  });
  render(<Complaints navigation={navigation} route={{} as any} />);
};

// The words of every Text drawn inside one complaint's card, in order (one entry per Text, '' for an
// empty one), so a test can read the decided block's heading, note and date as the rider sees them.
const textOf = (node: ReactTestInstance): string =>
  node.children
    .map(child => (typeof child === 'string' ? child : textOf(child)))
    .join('');
const cardTexts = (complaintId: string): string[] =>
  screen
    .getByTestId(`complaint-${complaintId}`)
    .findAll(node => (node.type as unknown) === 'Text')
    .map(textOf);

const decidedOn = (lang: Lang) =>
  lang === 'en' ? 'On 21 Nov, 18:00' : 'Ημερομηνία: 21 Nov, 18:00';

describe('Complaints screen: the finding on a decided complaint (row 267, spec 0075 AC-7)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useReplyToComplaint as jest.Mock).mockReturnValue({
      mutate: jest.fn(),
      isPending: false,
    });
  });

  afterAll(async () => {
    await i18n.changeLanguage('el');
  });

  describe.each(LANGS)('in %s', lang => {
    it.each(FINDINGS)(
      'a complaint about the rider decided %s shows that word in place of "Outcome"',
      async finding => {
        await renderIn(lang, [{ ...decidedAboutYou, finding }]);

        expect(screen.getByText(WORDS[lang][finding])).toBeTruthy();
        expect(screen.queryByText(WORDS[lang].outcome)).toBeNull();
        // Never the raw code.
        expect(screen.queryByText(finding)).toBeNull();
      },
    );

    it.each(FINDINGS)(
      'a complaint the rider filed, decided %s, shows that word in place of "Outcome"',
      async finding => {
        await renderIn(lang, [{ ...decidedFiledByYou, finding }]);

        expect(screen.getByText(WORDS[lang][finding])).toBeTruthy();
        expect(screen.queryByText(WORDS[lang].outcome)).toBeNull();
      },
    );

    it('an upheld decision shows the note right under the finding, then the date', async () => {
      const note = 'Left the food at the wrong door twice.';
      await renderIn(lang, [
        { ...decidedAboutYou, finding: 'UPHELD', outcome: note },
      ]);

      const texts = cardTexts('about-1');
      expect(texts.slice(-3)).toEqual([
        WORDS[lang].UPHELD,
        note,
        decidedOn(lang),
      ]);
    });

    it('a no fault decision with no note shows the finding and the date, and no empty line', async () => {
      await renderIn(lang, [
        { ...decidedAboutYou, finding: 'NO_FAULT', outcome: null },
      ]);

      const texts = cardTexts('about-1');
      expect(texts.slice(-2)).toEqual([WORDS[lang].NO_FAULT, decidedOn(lang)]);
      expect(texts).not.toContain('');
    });

    it('an unclear decision with a note shows the note under it', async () => {
      await renderIn(lang, [
        {
          ...decidedFiledByYou,
          finding: 'UNCLEAR',
          outcome: 'Neither side could show what happened.',
        },
      ]);

      expect(cardTexts('filed-1').slice(-3)).toEqual([
        WORDS[lang].UNCLEAR,
        'Neither side could show what happened.',
        decidedOn(lang),
      ]);
    });

    it('a decision made before findings (finding null) keeps "Outcome" over its text', async () => {
      const oldText = 'Co-op concluded the delay was due to roadworks.';
      await renderIn(lang, [
        { ...decidedAboutYou, finding: null, outcome: oldText },
      ]);

      expect(cardTexts('about-1').slice(-3)).toEqual([
        WORDS[lang].outcome,
        oldText,
        decidedOn(lang),
      ]);
      for (const finding of FINDINGS) {
        expect(screen.queryByText(WORDS[lang][finding])).toBeNull();
      }
    });

    it('a finding code the app does not know (a newer server) reads "Outcome", never the raw code', async () => {
      await renderIn(lang, [
        {
          ...decidedAboutYou,
          finding: 'PARTLY_UPHELD' as any,
          outcome: 'Some of it was so.',
        },
      ]);

      expect(screen.getByText(WORDS[lang].outcome)).toBeTruthy();
      expect(screen.getByText('Some of it was so.')).toBeTruthy();
      expect(screen.queryByText(/PARTLY_UPHELD/)).toBeNull();
      expect(screen.queryByText(/complaint_finding/)).toBeNull();
    });

    it('a finding is shown only on a decided complaint, never on an open or withdrawn one', async () => {
      // The server sends no finding on these; a stray one must still not be worded as a decision.
      await renderIn(lang, [
        {
          ...decidedAboutYou,
          id: 'open-1',
          status: 'OPEN',
          finding: 'UPHELD',
          decidedAt: null,
        },
        {
          ...decidedFiledByYou,
          id: 'withdrawn-1',
          status: 'WITHDRAWN',
          finding: 'NO_FAULT',
          decidedAt: null,
          withdrawnReason: 'Set aside.',
          withdrawnAt: '2026-11-21T12:00:00.000Z',
        },
      ]);

      for (const finding of FINDINGS) {
        expect(screen.queryByText(WORDS[lang][finding])).toBeNull();
      }
    });

    it('each decided card shows its own finding once, and nothing tallies them (value 5)', async () => {
      await renderIn(lang, [
        { ...decidedAboutYou, id: 'a', finding: 'UPHELD', outcome: 'Late.' },
        { ...decidedAboutYou, id: 'b', finding: 'UPHELD', outcome: 'Rude.' },
        { ...decidedAboutYou, id: 'c', finding: 'NO_FAULT', outcome: null },
      ]);

      expect(screen.getAllByText(WORDS[lang].UPHELD)).toHaveLength(2);
      expect(screen.getAllByText(WORDS[lang].NO_FAULT)).toHaveLength(1);
      expect(cardTexts('a').filter(x => x === WORDS[lang].UPHELD)).toHaveLength(
        1,
      );
      // No count of findings anywhere: no "2", "x2" or "2 upheld" beside a word.
      expect(screen.queryByText(/\b[23]\b(?! Nov)/)).toBeNull();
    });
  });
});
