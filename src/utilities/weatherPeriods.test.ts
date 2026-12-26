import i18n from '@app/localization/i18n';
import { setAppLocale } from '@app/utilities/locale';
import { weatherPeriodLine } from './weatherPeriods';

// Spec 0112 (AC-18, AC-21): one line of the past harsh weather periods list on "How offers and pay work".
describe('weatherPeriodLine (spec 0112, AC-18, AC-21)', () => {
  const t = (key: string, options?: Record<string, unknown>): string =>
    i18n.t(key, options) as string;

  beforeEach(async () => {
    await i18n.changeLanguage('en');
    setAppLocale('en');
  });

  afterEach(async () => {
    await i18n.changeLanguage('en');
    setAppLocale('en');
  });

  it('formats a same-day period with from, to, weather and percentage in English', () => {
    // 13:00Z to 15:00Z is 15:00 to 17:00 in Athens (UTC+2 in December).
    expect(
      weatherPeriodLine(
        {
          from: '2026-12-26T13:00:00.000Z',
          to: '2026-12-26T15:00:00.000Z',
          weather: 'RAIN',
          percent: 20,
        },
        t,
      ),
    ).toBe('Sat 26 Dec 15:00 to 17:00 · rain · +20%');
  });

  it('formats a same-day period in Greek with Greek weather word', async () => {
    await i18n.changeLanguage('el');
    setAppLocale('el');

    const line = weatherPeriodLine(
      {
        from: '2026-12-26T13:00:00.000Z',
        to: '2026-12-26T15:00:00.000Z',
        weather: 'RAIN',
        percent: 20,
      },
      t,
    );

    expect(line).toContain('26');
    expect(line).toContain('15:00 – 17:00');
    expect(line).toContain('· βροχή · +20%');
  });

  it('shows "on now" (and Greek equivalent) when a period has no end time', async () => {
    expect(
      weatherPeriodLine(
        {
          from: '2026-12-26T13:00:00.000Z',
          to: null,
          weather: 'WIND',
          percent: 15,
        },
        t,
      ),
    ).toBe('Sat 26 Dec 15:00, on now · wind · +15%');

    await i18n.changeLanguage('el');
    setAppLocale('el');

    const elLine = weatherPeriodLine(
      {
        from: '2026-12-26T13:00:00.000Z',
        to: null,
        weather: 'WIND',
        percent: 15,
      },
      t,
    );
    expect(elLine).toContain('15:00, ισχύει τώρα · άνεμος · +15%');
  });

  it('leaves the weather word out when weather is OTHER (in both languages)', async () => {
    const period = {
      from: '2026-12-26T13:00:00.000Z',
      to: '2026-12-26T15:00:00.000Z',
      weather: 'OTHER',
      percent: 25,
    };

    expect(weatherPeriodLine(period, t)).toBe(
      'Sat 26 Dec 15:00 to 17:00 · +25%',
    );

    await i18n.changeLanguage('el');
    setAppLocale('el');
    const elLine = weatherPeriodLine(period, t);
    expect(elLine).toContain('15:00 – 17:00 · +25%');
    expect(elLine).not.toContain('άλλο');
    expect(elLine).not.toContain('· ·');
  });

  it('leaves the weather word out without crashing for an unknown weather code', () => {
    const line = weatherPeriodLine(
      {
        from: '2026-12-26T13:00:00.000Z',
        to: '2026-12-26T15:00:00.000Z',
        weather: 'FUTURE_WEATHER',
        percent: 10,
      },
      t,
    );

    expect(line).toBe('Sat 26 Dec 15:00 to 17:00 · +10%');
    expect(line).not.toContain('FUTURE_WEATHER');
  });

  it('shows both dates when a period crosses midnight in Athens time (even on the same UTC date)', () => {
    // 20:00Z is 22:00 Athens on Sat 26 Dec; 23:30Z is 01:30 Athens on Sun 27 Dec.
    expect(
      weatherPeriodLine(
        {
          from: '2026-12-26T20:00:00.000Z',
          to: '2026-12-26T23:30:00.000Z',
          weather: 'COLD_SNOW',
          percent: 30,
        },
        t,
      ),
    ).toBe('Sat 26 Dec 22:00 to Sun 27 Dec 01:30 · cold or snow · +30%');
  });

  it.each([
    ['RAIN', 'rain', 'βροχή'],
    ['WIND', 'wind', 'άνεμος'],
    ['COLD_SNOW', 'cold or snow', 'κρύο ή χιόνι'],
    ['HEAT', 'heat', 'ζέστη'],
  ] as const)(
    'translates weather %s as "%s" in English and "%s" in Greek',
    async (weather, enWord, elWord) => {
      const period = {
        from: '2026-12-26T13:00:00.000Z',
        to: '2026-12-26T15:00:00.000Z',
        weather,
        percent: 20,
      };

      expect(weatherPeriodLine(period, t)).toContain(` · ${enWord} · `);

      await i18n.changeLanguage('el');
      setAppLocale('el');
      expect(weatherPeriodLine(period, t)).toContain(` · ${elWord} · `);
    },
  );
});
