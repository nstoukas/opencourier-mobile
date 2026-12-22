// Spec 0085 (AC-9): the words for an answer that failed, one function for every path. It also keeps the
// rules of the old `serverSentenceOf` (spec 0048, AC-5; spec 0054, AC-6): the server's sentence, in the
// rider's language when the app knows the code.
import { AxiosError } from 'axios';
import i18n from '@app/localization/i18n';
import { setAppLocale } from '@app/utilities/locale';
import { answerFailureOf } from './answerFailure';

const refused = (status: number, data: unknown): AxiosError => {
  const err = new AxiosError('Request failed');
  err.response = {
    status,
    statusText: 'Error',
    headers: {},
    config: {} as any,
    data,
  };
  return err;
};

const sentenceError = (message: string, code = 'SOMETHING_NEW') =>
  refused(409, { error: true, result: [{ code, message }] });

const inLanguage = async (language: 'en' | 'el') => {
  await i18n.changeLanguage(language);
  setAppLocale(language);
};

describe('answerFailureOf (spec 0085, AC-9)', () => {
  afterEach(async () => {
    await inLanguage('en');
  });

  it('says the sentence the server sent as the title', () => {
    expect(answerFailureOf(sentenceError('The pair changed.'), false)).toEqual({
      title: 'The pair changed.',
      sentence: 'The pair changed.',
    });
  });

  it("says a known code's sentence in the rider's language", async () => {
    const error = refused(409, { result: [{ code: 'STACK_CHANGED' }] });

    await inLanguage('en');
    expect(answerFailureOf(error, false).title).toBe(
      'One order of this pair changed before your answer arrived, so nothing was accepted. Check your offers again.',
    );
    await inLanguage('el');
    expect(answerFailureOf(error, false).title).toMatch(/[Α-Ωα-ω]/);
  });

  describe.each([
    [
      'en',
      {
        notAccepted: 'Your answer was not accepted',
        notSent: 'Your answer was not sent',
        again: 'Hold the button again.',
        auto: 'Automatic accept did not work',
        byHand: 'Hold Accept to take it.',
      },
    ],
    [
      'el',
      {
        notAccepted: 'Η απάντηση δεν έγινε δεκτή',
        notSent: 'Η απάντηση δεν στάλθηκε',
        again: 'Κρατήστε ξανά το κουμπί.',
        auto: 'Η αυτόματη αποδοχή δεν έγινε',
        byHand: 'Κρατήστε την Αποδοχή για να την πάρετε.',
      },
    ],
  ] as const)('in %s', (language, words) => {
    beforeEach(async () => {
      await inLanguage(language);
    });

    it.each([
      ['a 409 with no result', refused(409, { error: true })],
      ['a 409 with an empty result', refused(409, { result: [] })],
      ['a 500', refused(500, { result: [{ message: 'crash' }] })],
    ])('refused without words: %s', (_name, error) => {
      expect(answerFailureOf(error, false)).toEqual({
        title: words.notAccepted,
      });
    });

    it.each([
      ['a network error', new AxiosError('Network Error')],
      ['a timeout', new AxiosError('timeout', 'ECONNABORTED')],
      ['any other error', new Error('boom')],
    ])('nothing answered: %s', (_name, error) => {
      expect(answerFailureOf(error, false)).toEqual({
        title: words.notSent,
        line: words.again,
      });
    });

    it('an automatic accept with no sentence tells the rider to hold Accept', () => {
      for (const error of [new AxiosError('Network Error'), refused(500, {})]) {
        const failure = answerFailureOf(error, true);
        expect(failure.title).toBe(words.auto);
        expect(failure.line).toBe(words.byHand);
        expect(failure.sentence).toBeUndefined();
      }
    });

    it('an automatic accept with a sentence says it under the automatic title', () => {
      const failure = answerFailureOf(sentenceError('Shift is over.'), true);

      expect(failure).toEqual({
        title: words.auto,
        line: 'Shift is over.',
        sentence: 'Shift is over.',
      });
    });
  });
});
