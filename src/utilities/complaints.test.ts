import '@app/localization/i18n';
import i18n from '@app/localization/i18n';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATE_KEYS,
  COMPLAINT_TEXT_MAX_LENGTH,
  complaintCategoryKey,
  complaintDay,
  complaintStateOf,
  complaintWhoKey,
  repliesFirst,
} from './complaints';
import { Complaint, ComplaintAbout } from '@app/types/types';

// Spec 0052 (AC-1): Fixed categories per 'about' party, text limit, and translation keys.
describe('complaints utility (spec 0052, AC-1)', () => {
  it('defines the exact fixed categories per about party according to AC-1', () => {
    expect(COMPLAINT_CATEGORIES.RESTAURANT).toEqual([
      'LONG_WAIT',
      'FOOD_NOT_READY',
      'UNSAFE_PACKAGING',
      'RUDE_STAFF',
      'OTHER',
    ]);

    expect(COMPLAINT_CATEGORIES.CUSTOMER).toEqual([
      'ABUSE_OR_THREAT',
      'UNSAFE_ADDRESS',
      'NOT_ANSWERING',
      'OTHER',
    ]);

    expect(COMPLAINT_CATEGORIES.RIDER).toEqual([
      'LATE',
      'RUDE',
      'FOOD_DAMAGED',
      'OTHER',
    ]);
  });

  it('enforces a maximum complaint text length of 1000 characters', () => {
    expect(COMPLAINT_TEXT_MAX_LENGTH).toBe(1000);
  });

  it('generates the expected translation key for any category code', () => {
    expect(complaintCategoryKey('LONG_WAIT')).toBe(
      'translations:complaint_category_LONG_WAIT',
    );
    expect(complaintCategoryKey('OTHER')).toBe(
      'translations:complaint_category_OTHER',
    );
  });

  it('has corresponding translated strings in en translations for all defined categories', () => {
    const allAbouts: ComplaintAbout[] = ['RESTAURANT', 'CUSTOMER', 'RIDER'];
    for (const about of allAbouts) {
      for (const cat of COMPLAINT_CATEGORIES[about]) {
        const key = complaintCategoryKey(cat);
        const translated = i18n.t(key);
        // Translation must not return the raw key
        expect(translated).not.toBe(key);
        expect(translated.length).toBeGreaterThan(0);
      }
    }
  });
});

// Spec 0092 (AC-14): who a complaint is about, its day, where it stands and the order of the list.
describe('complaint list helpers (spec 0092)', () => {
  const complaint = (over: Partial<Complaint>): Complaint =>
    ({
      id: 'c-1',
      role: 'ABOUT_YOU',
      filedBy: 'RESTAURANT',
      about: 'RIDER',
      status: 'AWAITING_REPLY',
      text: 'Late.',
      hasPhoto: false,
      riderReply: null,
      repliedAt: null,
      finding: null,
      outcome: null,
      withdrawnReason: null,
      ...over,
    } as Complaint);

  it.each([
    [{ role: 'ABOUT_YOU', filedBy: 'RESTAURANT' }, 'about_you_restaurant'],
    [{ role: 'ABOUT_YOU', filedBy: 'ADMIN' }, 'about_you_coop'],
    [{ role: 'FILED_BY_YOU', about: 'CUSTOMER' }, 'yours_customer'],
    [{ role: 'FILED_BY_YOU', about: 'RESTAURANT' }, 'yours_restaurant'],
  ] as [Partial<Complaint>, string][])('%j is %s', (over, key) => {
    expect(complaintWhoKey(complaint(over))).toBe(
      `translations:complaint_${key}`,
    );
  });

  it("gives the day on the co-op's clock", () => {
    expect(complaintDay('2026-12-20T22:30:00.000Z')).toBe('21 Dec');
  });

  it.each([
    [{}, 'reply', 'Needs your reply'],
    [{ role: 'FILED_BY_YOU' }, 'open', 'With the co-op'],
    [{ status: 'OPEN' }, 'open', 'With the co-op'],
    [{ textErasedAt: '2026-12-01T00:00:00Z' }, 'open', 'With the co-op'],
    [{ status: 'DECIDED' }, 'decided', 'Outcome'],
    [{ status: 'WITHDRAWN' }, 'withdrawn', 'Withdrawn'],
  ] as [Partial<Complaint>, 'reply' | 'open' | 'decided' | 'withdrawn', string][])(
    '%j stands as %s: "%s"',
    (over, state, words) => {
      expect(complaintStateOf(complaint(over))).toBe(state);
      expect(i18n.t(COMPLAINT_STATE_KEYS[state], { lng: 'en' })).toBe(words);
    },
  );

  it('stands those that need a reply first and keeps the order of the rest', () => {
    const list = [
      complaint({ id: 'newest', status: 'DECIDED' }),
      complaint({ id: 'reply-1' }),
      complaint({ id: 'open', status: 'OPEN' }),
      complaint({ id: 'reply-2' }),
      complaint({ id: 'oldest', status: 'WITHDRAWN' }),
    ];
    expect(repliesFirst(list).map(item => item.id)).toEqual([
      'reply-1',
      'reply-2',
      'newest',
      'open',
      'oldest',
    ]);
    // The list it was given is left as it was.
    expect(list[0].id).toBe('newest');
  });
});
