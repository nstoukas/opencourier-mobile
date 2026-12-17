import '@app/localization/i18n';
import i18n from '@app/localization/i18n';
import { caseWords, noteOnJob } from './caseWords';

// Spec 0078 (AC-7): the co-op erases the words of a closed case after some months and the server sends
// the text empty with `textErasedAt`. What stands in its place: the words, "(text erased)", or nothing
// where nobody wrote. An older server sends no `textErasedAt` at all.
describe('caseWords (spec 0078, AC-7)', () => {
  const ERASED_AT = '2026-12-01T03:40:00.000Z';

  it('shows the words as they are when nothing was erased', () => {
    expect(caseWords('The bag was torn', null)).toEqual({
      text: 'The bag was torn',
      erased: false,
    });
  });

  it('an older server that sends no textErasedAt shows the words as before', () => {
    expect(caseWords('The bag was torn', undefined)).toEqual({
      text: 'The bag was torn',
      erased: false,
    });
  });

  it('nothing to show where nobody wrote and nothing was erased', () => {
    expect(caseWords(null, null)).toBeNull();
    expect(caseWords('', null)).toBeNull();
    expect(caseWords(undefined, undefined)).toBeNull();
  });

  it('an erased text says it was erased, whatever the server sent in its place', () => {
    expect(caseWords('', ERASED_AT)).toEqual({ text: '', erased: true });
    expect(caseWords(null, ERASED_AT)).toEqual({ text: '', erased: true });
    // Never the old words, even if a server sent some beside the erase date.
    expect(caseWords('left over', ERASED_AT)).toEqual({
      text: '',
      erased: true,
    });
  });
});

describe("noteOnJob: dispatch's sentence on a job's card (spec 0078, AC-7)", () => {
  const t = (key: string) => i18n.t(key) as string;
  const ERASED_AT = '2026-12-01T03:40:00.000Z';

  afterEach(async () => {
    if (i18n.language !== 'en') {
      await i18n.changeLanguage('en');
    }
  });

  it('a sentence that is still there is shown trimmed and opens on a tap', () => {
    expect(noteOnJob('  Wait two minutes  ', null, t)).toEqual({
      note: 'Wait two minutes',
      opens: true,
    });
  });

  it('no sentence: nothing to show and nothing to open', () => {
    expect(noteOnJob(null, null, t)).toEqual({
      note: undefined,
      opens: false,
    });
    expect(noteOnJob('   ', undefined, t)).toEqual({
      note: undefined,
      opens: false,
    });
  });

  it('an erased sentence reads "(text erased)" and does not open', () => {
    expect(noteOnJob('', ERASED_AT, t)).toEqual({
      note: '(text erased)',
      opens: false,
    });
    expect(noteOnJob(null, ERASED_AT, t)).toEqual({
      note: '(text erased)',
      opens: false,
    });
  });

  it('in Greek the erased line reads «(το κείμενο διαγράφηκε)»', async () => {
    await i18n.changeLanguage('el');
    expect(noteOnJob('', ERASED_AT, t)).toEqual({
      note: '(το κείμενο διαγράφηκε)',
      opens: false,
    });
  });
});
