import { spawnSync } from 'child_process';
import { setAppLocale } from './locale';
import { coopDayAndClock, monthLabel, withMonthLabel } from './dateLabels';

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
