import React from 'react';
import { act, render } from '@testing-library/react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import i18n from '@app/localization/i18n';
import { ComplaintPage } from './ComplaintPage';
import {
  useComplaintsInView,
  useReplyToComplaint,
} from '@app/hooks/useComplaints';
import { Complaint } from '@app/types/types';

jest.mock('@app/hooks/useComplaints', () => ({
  useComplaintsInView: jest.fn(),
  useReplyToComplaint: jest.fn(),
}));

jest.mock('@app/services/complaintNotice', () => ({
  clearComplaintNotice: jest.fn(),
}));

// Row 267, spec 0075 (AC-7), moved to the complaint's page by spec 0092 (AC-15): a decided complaint shows
// "Outcome", then its finding's word in the rider's language, then the note when there is one; an old decision
// (no finding) has "Outcome" over its text; a code the app does not know shows "Outcome" alone, never the raw
// code. Every word is pinned literally, in English and in Greek.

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
  goBack: jest.fn(),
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
  (useComplaintsInView as jest.Mock).mockReturnValue({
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
  list.forEach(({ id }) => {
    const view = render(
      <ComplaintPage
        navigation={navigation}
        route={{ params: { complaintId: id } } as any}
      />,
    );
    pages.set(id, view);
  });
};

// One page is rendered for each complaint of the list; each is read on its own.
const pages = new Map<string, ReturnType<typeof render>>();

// The words of every Text drawn inside one complaint's card, in order (one entry per Text, '' for an
// empty one), so a test can read the decided block's heading, note and date as the rider sees them.
const textOf = (node: ReactTestInstance): string =>
  node.children
    .map(child => (typeof child === 'string' ? child : textOf(child)))
    .join('');
// The words of every Text under the header, top to bottom.
const cardTexts = (complaintId: string): string[] =>
  pages
    .get(complaintId)!
    .UNSAFE_root.findAll(node => (node.type as unknown) === 'Text')
    .map(textOf)
    .slice(1);

const decidedOn = (lang: Lang) =>
  lang === 'en' ? 'On 21 Nov, 18:00' : 'Ημερομηνία: 21 Nov, 18:00';

describe('Complaint page: the finding on a decided complaint (row 267, spec 0075 AC-7)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    pages.clear();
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
      'a complaint about the rider decided %s shows that word under "Outcome"',
      async finding => {
        await renderIn(lang, [{ ...decidedAboutYou, finding }]);

        expect(cardTexts('about-1').slice(-3)).toEqual([
          WORDS[lang].outcome,
          WORDS[lang][finding],
          decidedOn(lang),
        ]);
        // Never the raw code.
        expect(cardTexts('about-1')).not.toContain(finding);
      },
    );

    it.each(FINDINGS)(
      'a complaint the rider filed, decided %s, shows that word under "Outcome"',
      async finding => {
        await renderIn(lang, [{ ...decidedFiledByYou, finding }]);

        expect(cardTexts('filed-1').slice(-3)).toEqual([
          WORDS[lang].outcome,
          WORDS[lang][finding],
          decidedOn(lang),
        ]);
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
        expect(cardTexts('about-1')).not.toContain(WORDS[lang][finding]);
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

      expect(cardTexts('about-1').slice(-3)).toEqual([
        WORDS[lang].outcome,
        'Some of it was so.',
        decidedOn(lang),
      ]);
      expect(cardTexts('about-1').join()).not.toMatch(
        /PARTLY_UPHELD|complaint_finding/,
      );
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
        for (const id of ['open-1', 'withdrawn-1']) {
          expect(cardTexts(id)).not.toContain(WORDS[lang][finding]);
        }
      }
    });

    it('each decided card shows its own finding once, and nothing tallies them (value 5)', async () => {
      await renderIn(lang, [
        { ...decidedAboutYou, id: 'a', finding: 'UPHELD', outcome: 'Late.' },
        { ...decidedAboutYou, id: 'b', finding: 'UPHELD', outcome: 'Rude.' },
        { ...decidedAboutYou, id: 'c', finding: 'NO_FAULT', outcome: null },
      ]);

      for (const [id, word] of [
        ['a', WORDS[lang].UPHELD],
        ['b', WORDS[lang].UPHELD],
        ['c', WORDS[lang].NO_FAULT],
      ]) {
        expect(cardTexts(id).filter(x => x === word)).toHaveLength(1);
        // No count of findings anywhere: no "2", "x2" or "2 upheld" beside a word.
        expect(cardTexts(id).join(' | ')).not.toMatch(/\b[23]\b(?! Nov)/);
      }
    });
  });
});
