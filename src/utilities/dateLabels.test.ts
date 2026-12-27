import { spawnSync } from 'child_process';
import { setAppLocale } from './locale';
import {
  coopDayAndClock,
  coopDayOf,
  dayLabel,
  monthLabel,
  shortDayLabel,
  withMonthLabel,
} from './dateLabels';

// Row 237 (item 5): rider-facing month and date labels in the app's language and on the co-op's clock
// (Europe/Athens), never raw "2026-11" or ISO timestamps.
describe('dateLabels (row 237, item 5)', () => {
  afterEach(() => {
    setAppLocale('en');
  });

  describe('monthLabel', () => {
    it('formats YYYY-MM as "Νοέμβριος 2026" in Greek and "November 2026" in English', () => {
      setAppLocale('el');
      expect(monthLabel('2026-11')).toBe('Νοέμβριος 2026');
      expect(monthLabel('2026-10')).toBe('Οκτώβριος 2026');

      setAppLocale('en');
      expect(monthLabel('2026-11')).toBe('November 2026');
      expect(monthLabel('2026-10')).toBe('October 2026');
    });

    it.each(['', '2026-13', '2026-11-28', 'not-a-month', '2026-1'])(
      'returns text that is not strictly YYYY-MM unchanged (%p)',
      bad => {
        setAppLocale('el');
        expect(monthLabel(bad)).toBe(bad);
      },
    );
  });

  describe('withMonthLabel', () => {
    it('replaces a leading statement month while keeping the rest ("2026-10 PDF" -> "Οκτώβριος 2026 PDF")', () => {
      setAppLocale('el');
      expect(withMonthLabel('2026-10 PDF')).toBe('Οκτώβριος 2026 PDF');
      expect(withMonthLabel('2026-09 CSV')).toBe('Σεπτέμβριος 2026 CSV');

      setAppLocale('en');
      expect(withMonthLabel('2026-10 PDF')).toBe('October 2026 PDF');
    });

    it.each(['PDF 2026-10', 'Account changed', '', '2026-13 PDF'])(
      'returns text unchanged when it does not start with a valid YYYY-MM (%p)',
      text => {
        setAppLocale('el');
        expect(withMonthLabel(text)).toBe(text);
      },
    );
  });

  describe('coopDayAndClock', () => {
    it('formats an instant late on the 30th in UTC that is already the 1st in Athens as the 1st', () => {
      // 2026-11-30 22:30 UTC is 2026-12-01 00:30 in Europe/Athens (UTC+2 in winter).
      const lateUtc = Date.parse('2026-11-30T22:30:00.000Z');

      setAppLocale('en');
      expect(coopDayAndClock(lateUtc)).toBe('1 December 2026, 00:30');

      setAppLocale('el');
      expect(coopDayAndClock(lateUtc)).toBe('1 Δεκεμβρίου 2026, 00:30');
    });

    it('uses Europe/Athens even when the machine runs under TZ=UTC (not the machine zone)', () => {
      // Run the real modules in a child Node process started in TZ=UTC so any local-timezone bug fails
      // regardless of the developer machine's own timezone.
      const ts = require('typescript');
      const fs = require('fs');
      const path = require('path');

      const compile = (file: string) =>
        ts.transpileModule(fs.readFileSync(file, 'utf8'), {
          compilerOptions: {
            module: ts.ModuleKind.CommonJS,
            target: ts.ScriptTarget.ES2019,
            esModuleInterop: true,
          },
        }).outputText;

      const timeWorkedJs = compile(path.join(__dirname, 'timeWorked.ts'));
      const dateLabelsJs = compile(path.join(__dirname, 'dateLabels.ts'));
      const localeJs = compile(path.join(__dirname, 'locale.ts'));

      const script = `
        const loadModule = (code, customRequire) => {
          const mod = { exports: {} };
          const fn = new Function('require', 'module', 'exports', code);
          fn(customRequire, mod, mod.exports);
          return mod.exports;
        };
        const localeMod = loadModule(${JSON.stringify(localeJs)}, require);
        const timeWorkedMod = loadModule(${JSON.stringify(timeWorkedJs)}, id =>
          id === '@app/utilities/locale' ? localeMod : require(id),
        );
        const dateLabelsMod = loadModule(${JSON.stringify(dateLabelsJs)}, id =>
          id === '@app/utilities/timeWorked' ? timeWorkedMod : require(id),
        );
        const lateUtc = Date.parse('2026-11-30T22:30:00.000Z');
        localeMod.setAppLocale('en');
        const en = dateLabelsMod.coopDayAndClock(lateUtc);
        localeMod.setAppLocale('el');
        const el = dateLabelsMod.coopDayAndClock(lateUtc);
        process.stdout.write(JSON.stringify({ offset: new Date(lateUtc).getTimezoneOffset(), en, el }));
      `;

      const run = spawnSync(process.execPath, ['-e', script], {
        env: { ...process.env, TZ: 'UTC' },
        encoding: 'utf8',
      });
      if (run.status !== 0) {
        throw new Error(run.stderr);
      }
      const result = JSON.parse(run.stdout) as {
        offset: number;
        en: string;
        el: string;
      };
      // Confirm the child really ran in UTC (offset 0).
      expect(result.offset).toBe(0);
      expect(result.en).toBe('1 December 2026, 00:30');
      expect(result.el).toBe('1 Δεκεμβρίου 2026, 00:30');
    });
  });
});

// Spec 0027 and row 237, moved from shiftDays.ts by spec 0092: an Athens date in words, which the phone's own
// time zone must never move.
describe('dayLabel and shortDayLabel (spec 0092)', () => {
  afterEach(() => {
    setAppLocale('en');
  });

  it.each([
    ['2026-11-07', 'Saturday 7 Nov', '7 Nov'],
    ['2026-12-31', 'Thursday 31 Dec', '31 Dec'],
    ['2027-01-01', 'Friday 1 Jan', '1 Jan'],
    ['2026-10-25', 'Sunday 25 Oct', '25 Oct'],
    ['2027-03-28', 'Sunday 28 Mar', '28 Mar'],
    ['2028-02-29', 'Tuesday 29 Feb', '29 Feb'],
  ])('%s is %s, and short %s', (date, long, short) => {
    expect(dayLabel(date)).toBe(long);
    expect(shortDayLabel(date)).toBe(short);
  });

  it.each([
    ['2026-11-07', 'Σάββατο 7 Νοε'],
    ['2026-12-31', 'Πέμπτη 31 Δεκ'],
    ['2027-01-01', 'Παρασκευή 1 Ιαν'],
  ])('in Greek, %s is %s', (date, label) => {
    setAppLocale('el');
    expect(dayLabel(date)).toBe(label);
  });

  // Setting process.env.TZ inside a Jest test does not change the zone, so the real source runs in a child
  // Node process started in each zone. Only moment is handed to it: these two need nothing else.
  describe('in the phone zones furthest from UTC', () => {
    const ts = require('typescript');
    const source = require('fs').readFileSync(
      require('path').join(__dirname, 'dateLabels.ts'),
      'utf8',
    );
    const compiled = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2019,
        esModuleInterop: true,
      },
    }).outputText;
    const dates = ['2026-11-07', '2026-12-31', '2027-01-01', '2026-10-25'];

    it.each([
      ['Pacific/Kiritimati', -14 * 60],
      ['America/Adak', 10 * 60],
    ])('%s', (zone, expectedOffset) => {
      const script = `
        const module = { exports: {} };
        const load = id => (id === 'moment' ? require('moment') : {});
        new Function('require', 'module', 'exports', ${JSON.stringify(
          compiled,
        )})(load, module, module.exports);
        process.stdout.write(JSON.stringify({
          offset: new Date(Date.UTC(2026, 10, 7)).getTimezoneOffset(),
          labels: ${JSON.stringify(dates)}.map(module.exports.dayLabel),
        }));
      `;
      const run = spawnSync(process.execPath, ['-e', script], {
        env: { ...process.env, TZ: zone },
        encoding: 'utf8',
      });
      expect(run.stderr).toBe('');
      expect(JSON.parse(run.stdout)).toEqual({
        offset: expectedOffset,
        labels: [
          'Saturday 7 Nov',
          'Thursday 31 Dec',
          'Friday 1 Jan',
          'Sunday 25 Oct',
        ],
      });
    });
  });
});

// Spec 0117 (AC-2, "Value sourcing"): the day a phone signed in, as "Changes by the co-op" shows a day: on the
// co-op's clock (Europe/Athens), with the year only when it is not this year.
describe('coopDayOf (spec 0117, AC-2)', () => {
  beforeEach(() => {
    jest
      .spyOn(Date, 'now')
      .mockReturnValue(Date.parse('2026-12-20T10:00:00.000Z'));
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    ['a day of this year', '2026-12-13T12:20:00.000Z', '13/12'],
    [
      'a day of last year, with its year',
      '2025-12-13T12:20:00.000Z',
      '13/12/2025',
    ],
    // 22:30 UTC is 00:30 the next day in Athens (two hours ahead in winter).
    ['close to midnight, the Athens day', '2026-12-13T22:30:00.000Z', '14/12'],
    // Three hours ahead in summer: 21:30 UTC on 30 June is already 1 July.
    ['close to midnight in summer', '2026-06-30T21:30:00.000Z', '01/07'],
    // 23:30 UTC on New Year's Eve 2025 is already 2026 in Athens: this year, so no year.
    [
      'the first minutes of this year in Athens',
      '2025-12-31T23:30:00.000Z',
      '01/01',
    ],
  ])('%s: %s is %s', (_name, iso, day) => {
    expect(coopDayOf(Date.parse(iso))).toBe(day);
  });

  it('decides "this year" on the co-op\'s clock too', () => {
    // Now is 23:30 UTC on New Year's Eve 2026: in Athens it is already 2027.
    jest
      .spyOn(Date, 'now')
      .mockReturnValue(Date.parse('2026-12-31T23:30:00.000Z'));

    expect(coopDayOf(Date.parse('2026-12-13T12:20:00.000Z'))).toBe(
      '13/12/2026',
    );
  });

  // A running Jest cannot change its own time zone, so the real source runs in a second Node started in the
  // phone's zone. It joins the day and the time exactly as the "Signed in phones" line does.
  describe("whatever the phone's own time zone is", () => {
    const ts = require('typescript');
    const fs = require('fs');
    const path = require('path');
    const compile = (file: string): string =>
      ts.transpileModule(fs.readFileSync(path.join(__dirname, file), 'utf8'), {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2019,
          esModuleInterop: true,
        },
      }).outputText;

    it.each([
      // Where the phone's own clock still reads the afternoon of the 13th.
      ['America/Los_Angeles', 480],
      // Where the phone's own clock already reads late morning on the 14th.
      ['Pacific/Auckland', -780],
      ['UTC', 0],
    ])('%s', (zone, expectedOffset) => {
      const script = `
        const loadModule = (code, customRequire) => {
          const mod = { exports: {} };
          new Function('require', 'module', 'exports', code)(customRequire, mod, mod.exports);
          return mod.exports;
        };
        Date.now = () => Date.parse('2026-12-20T10:00:00.000Z');
        const localeMod = loadModule(${JSON.stringify(
          compile('locale.ts'),
        )}, require);
        const timeWorkedMod = loadModule(${JSON.stringify(
          compile('timeWorked.ts'),
        )}, id => (id === '@app/utilities/locale' ? localeMod : require(id)));
        const dateLabelsMod = loadModule(${JSON.stringify(
          compile('dateLabels.ts'),
        )}, id => (id === '@app/utilities/timeWorked' ? timeWorkedMod : require(id)));
        const line = iso => {
          const at = Date.parse(iso);
          return dateLabelsMod.coopDayOf(at) + ', ' + timeWorkedMod.coopClock(at);
        };
        process.stdout.write(JSON.stringify({
          offset: new Date(Date.UTC(2026, 11, 13)).getTimezoneOffset(),
          lines: [
            line('2026-12-13T22:30:00.000Z'),
            line('2026-12-13T12:20:00.000Z'),
            line('2025-12-31T21:59:00.000Z'),
          ],
        }));
      `;
      const run = spawnSync(process.execPath, ['-e', script], {
        env: { ...process.env, TZ: zone },
        encoding: 'utf8',
      });
      if (run.status !== 0) {
        throw new Error(run.stderr);
      }

      expect(JSON.parse(run.stdout)).toEqual({
        // The child really ran in that zone.
        offset: expectedOffset,
        lines: ['14/12, 00:30', '13/12, 14:20', '31/12/2025, 23:59'],
      });
    });
  });
});
