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

// Row 263: an admin may add their own short words to a stop ("Road closed at the port"). The backend sends them
// as `messageParams.reasonText`; the Home banner shows them after the sentence it words in the rider's language,
// joined by a colon with the sentence's closing full stop dropped (review ruling), and shown exactly as written.
describe('dispatchStopSentence with a written reason (row 263)', () => {
  let nowSpy: jest.SpyInstance;

  beforeEach(async () => {
    await i18n.changeLanguage('en');
    // 10:00 UTC on 15 July is 13:00 in Athens, so 14:00Z reads "17:00" today.
    nowSpy = jest
      .spyOn(Date, 'now')
      .mockReturnValue(Date.parse('2026-07-15T10:00:00Z'));
  });

  afterEach(async () => {
    nowSpy.mockRestore();
    await i18n.changeLanguage('en');
  });

  const stopped = (params: Record<string, unknown>) => ({
    message:
      'Dispatch is stopped until 17:00 (other reasons): Road closed at the port',
    messageCode: 'DISPATCH_STOPPED_RIDER',
    messageParams: {
      reason: 'OTHER',
      until: '2026-07-15T14:00:00Z',
      ...params,
    },
  });

  it('puts the written reason after the stop sentence with a colon, in English and in Greek', async () => {
    const stop = stopped({ reasonText: 'Road closed at the port' });

    expect(dispatchStopSentence(stop)).toBe(
      'Dispatch is stopped until 17:00 (other reasons): Road closed at the port',
    );

    await i18n.changeLanguage('el');
    expect(dispatchStopSentence(stop)).toBe(
      'Οι διανομές έχουν σταματήσει έως τις 17:00 (άλλοι λόγοι): Road closed at the port',
    );
  });

  it('never joins the written reason after a full stop (". Road closed"), the ruling', async () => {
    const stop = stopped({ reasonText: 'Road closed at the port' });

    expect(dispatchStopSentence(stop)).not.toContain('.');
    await i18n.changeLanguage('el');
    expect(dispatchStopSentence(stop)).not.toMatch(/\)\.\s/);
    expect(dispatchStopSentence(stop)).toContain('): Road closed at the port');
  });

  it('adds the written reason to an open ended stop too, in both languages', async () => {
    const stop = {
      message:
        'Dispatch is stopped until the co-op restarts it (storm): Fallen trees',
      messageCode: 'DISPATCH_STOPPED_RIDER_OPEN',
      messageParams: { reason: 'STORM', reasonText: 'Fallen trees' },
    };

    expect(dispatchStopSentence(stop)).toBe(
      'Dispatch is stopped until the co-op restarts it (storm): Fallen trees',
    );
    await i18n.changeLanguage('el');
    expect(dispatchStopSentence(stop)).toBe(
      'Οι διανομές έχουν σταματήσει μέχρι να τις ξεκινήσει ξανά ο συνεταιρισμός (καταιγίδα): Fallen trees',
    );
  });

  it.each([
    [
      'DISPATCH_STOPS_RIDER_SAME_DAY',
      {
        startsAt: '2026-07-15T15:00:00Z',
        endsAt: '2026-07-15T18:00:00Z',
      },
      'Dispatch stops today 18:00 to 21:00 (heat): 41 degrees',
      'Οι διανομές σταματούν σήμερα 18:00 έως 21:00 (καύσωνας): 41 degrees',
    ],
    [
      'DISPATCH_STOPS_RIDER_OPEN',
      { startsAt: '2026-07-15T15:00:00Z' },
      'Dispatch stops today from 18:00 until dispatch restarts (heat): 41 degrees',
      'Οι διανομές σταματούν σήμερα από τις 18:00 μέχρι να ξαναρχίσουν (καύσωνας): 41 degrees',
    ],
  ])(
    'adds the written reason to a stop that starts soon (%s), in both languages',
    async (code, times, english, greek) => {
      const stop = {
        message: 'server English',
        messageCode: code,
        messageParams: { reason: 'HEAT', reasonText: '41 degrees', ...times },
      };

      expect(dispatchStopSentence(stop)).toBe(english);
      await i18n.changeLanguage('el');
      expect(dispatchStopSentence(stop)).toBe(greek);
    },
  );

  it.each([
    ['left out', {}],
    ['null', { reasonText: null }],
    ['empty', { reasonText: '' }],
    ['spaces only', { reasonText: '   ' }],
    ['not a string', { reasonText: 42 }],
  ])(
    'with no written reason (%s) the sentence is exactly as before, full stop kept, in both languages',
    async (_label, params) => {
      const stop = stopped(params);

      expect(dispatchStopSentence(stop)).toBe(
        'Dispatch is stopped until 17:00 (other reasons).',
      );
      await i18n.changeLanguage('el');
      expect(dispatchStopSentence(stop)).toBe(
        'Οι διανομές έχουν σταματήσει έως τις 17:00 (άλλοι λόγοι).',
      );
    },
  );

  it('shows the words as written: never translated, never read as a template, only trimmed', async () => {
    const written =
      'Δρόμος κλειστός: see {{until}} $t(server.enum.dispatchStopReason.HEAT) & <b>port</b>';
    const stop = stopped({ reasonText: `  ${written}  ` });

    expect(dispatchStopSentence(stop)).toBe(
      `Dispatch is stopped until 17:00 (other reasons): ${written}`,
    );
    await i18n.changeLanguage('el');
    expect(dispatchStopSentence(stop)).toBe(
      `Οι διανομές έχουν σταματήσει έως τις 17:00 (άλλοι λόγοι): ${written}`,
    );
  });

  it('shows the server English as sent when the app has no text for the code, without adding the words twice', async () => {
    const stop = {
      message: 'Dispatch is stopped for a new reason: Road closed at the port',
      messageCode: 'DISPATCH_STOPPED_SOME_FUTURE_CODE',
      messageParams: { reason: 'OTHER', reasonText: 'Road closed at the port' },
    };

    expect(dispatchStopSentence(stop)).toBe(
      'Dispatch is stopped for a new reason: Road closed at the port',
    );
    await i18n.changeLanguage('el');
    expect(dispatchStopSentence(stop)).toBe(
      'Dispatch is stopped for a new reason: Road closed at the port',
    );
    expect(
      dispatchStopSentence({ ...stop, messageCode: null }).match(
        /Road closed/g,
      ),
    ).toHaveLength(1);
  });
});
