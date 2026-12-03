import i18n from '@app/localization/i18n';
import { dispatchStopSentence } from './dispatchStopSentence';

// Row 207 / spec 0014: the Home banner and the stop notice both word a stop's sentence here,
// using the rider's language from messageCode/messageParams when the app has the text, else the server's English.
describe('dispatchStopSentence (spec 0014, row 207)', () => {
  let nowSpy: jest.SpyInstance;

  beforeEach(async () => {
    await i18n.changeLanguage('en');
    // Fix "today" on Athens time (UTC+3 in July) so "until 17:00" never changes with the test date.
    nowSpy = jest
      .spyOn(Date, 'now')
      .mockReturnValue(Date.parse('2026-07-15T10:00:00Z'));
  });

  afterEach(async () => {
    nowSpy.mockRestore();
    await i18n.changeLanguage('en');
  });

  it('renders DISPATCH_STOPPED_RIDER in English from messageCode and messageParams', () => {
    const sentence = dispatchStopSentence({
      message: 'Fallback English',
      messageCode: 'DISPATCH_STOPPED_RIDER',
      messageParams: {
        reason: 'HEAT',
        until: '2026-07-15T14:00:00Z',
      },
    });

    expect(sentence).toBe('Dispatch is stopped until 17:00 (heat).');
  });

  it('renders DISPATCH_STOPPED_RIDER in Greek when the app language is el', async () => {
    await i18n.changeLanguage('el');

    const sentence = dispatchStopSentence({
      message: 'Dispatch is stopped until 17:00 (heat).',
      messageCode: 'DISPATCH_STOPPED_RIDER',
      messageParams: {
        reason: 'HEAT',
        until: '2026-07-15T14:00:00Z',
      },
    });

    expect(sentence).toBe(
      'Οι διανομές έχουν σταματήσει έως τις 17:00 (καύσωνας).',
    );
  });

  it('renders DISPATCH_STOPPED_RIDER_OPEN in both English and Greek', async () => {
    const stop = {
      message: 'Fallback English open stop',
      messageCode: 'DISPATCH_STOPPED_RIDER_OPEN',
      messageParams: { reason: 'STORM' },
    };

    expect(dispatchStopSentence(stop)).toBe(
      'Dispatch is stopped until the co-op restarts it (storm).',
    );

    await i18n.changeLanguage('el');
    expect(dispatchStopSentence(stop)).toBe(
      'Οι διανομές έχουν σταματήσει μέχρι να τις ξεκινήσει ξανά ο συνεταιρισμός (καταιγίδα).',
    );
  });

  it('falls back to the server English message when messageCode is unknown, even in Greek', async () => {
    await i18n.changeLanguage('el');

    const sentence = dispatchStopSentence({
      message: 'Dispatch is stopped for a new server reason.',
      messageCode: 'UNKNOWN_FUTURE_STOP_CODE',
      messageParams: { reason: 'OTHER' },
    });

    expect(sentence).toBe('Dispatch is stopped for a new server reason.');
  });

  it.each([null, undefined, ''])(
    'falls back to the server English message when messageCode is %s',
    async code => {
      await i18n.changeLanguage('el');

      const sentence = dispatchStopSentence({
        message: 'Dispatch is stopped until 17:00 (heat).',
        messageCode: code,
        messageParams: null,
      });

      expect(sentence).toBe('Dispatch is stopped until 17:00 (heat).');
    },
  );

  it('handles null or missing messageParams without throwing', () => {
    expect(() =>
      dispatchStopSentence({
        message: 'Fallback',
        messageCode: 'DISPATCH_STOPPED_RIDER_OPEN',
        messageParams: null,
      }),
    ).not.toThrow();
  });
});
