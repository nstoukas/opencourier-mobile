import fs from 'fs';
import path from 'path';
import * as constants from '@app/utilities/constants';
import enTranslations from '@app/localization/en/translations';
import elTranslations from '@app/localization/el/translations';

// Scope row 259, spec 0074 AC-5 (mobile half): the unused upstream list of
// "earning methods" (per delivery, distance based, surge pricing, minimum
// guarantee), its EarningMethod type and the six translations only it used are
// deleted in both languages. Binding value 5: no dynamic pricing, so nothing
// surge may come back into the rider app. The one exception AC-5 keeps on
// purpose is the field PayRate.surgePricingPreference in src/types/types.ts.

const rootDir = path.resolve(__dirname, '../..');
const srcDir = path.resolve(__dirname, '..');

function getSourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...getSourceFiles(full));
    } else if (
      /\.(ts|tsx|js|jsx|json)$/.test(entry.name) &&
      !/\.test\.(ts|tsx|js|jsx)$/.test(entry.name)
    ) {
      files.push(full);
    }
  }
  return files;
}

// Blanks out comments while keeping newlines so line numbers stay accurate.
// XML files (such as Android strings.xml) only have <!-- --> comments, so a URL
// like https://example.com/surge is never mistaken for a // line comment.
// JS/TS files blank out // and /* */ comments while keeping string literals, so
// a note explaining that surge pricing was removed never trips the guard.
function stripComments(filePath: string, source: string): string {
  if (/\.xml$/i.test(filePath)) {
    return source.replace(/<!--[\s\S]*?-->/g, match =>
      match.replace(/[^\n]/g, ' '),
    );
  }
  return source.replace(
    /('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`)|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,
    (match, quoted) => (quoted ? match : match.replace(/[^\n]/g, ' ')),
  );
}

// The six keys AC-5 deletes, and the labels they carried in each language.
const REMOVED_KEYS = [
  'earning_method',
  'select_earning_method',
  'per_delivery_rate',
  'distance_based_rate',
  'surge_pricing',
  'min_earnings_guarantee',
] as const;

const REMOVED_LABELS = {
  en: [
    'Earning Method',
    'Select your preference for earning method',
    'Per Delivery Rate',
    'Distance-Based Rate',
    'Surge Pricing Preference',
    'Minimum Earnings Guarantee',
  ],
  // 'Τρόπος αμοιβής' (the old earning_method) is left out: the kept key
  // earnings_method carries the same Greek words.
  el: [
    'Επιλέξτε πώς προτιμάτε να αμείβεστε',
    'Αμοιβή ανά παράδοση',
    'Αμοιβή ανάλογα με την απόσταση',
    'Προτίμηση για δυναμική τιμολόγηση',
    'Εγγυημένες ελάχιστες αποδοχές',
  ],
} as const;

const TABLES = [
  ['en', enTranslations as Record<string, unknown>],
  ['el', elTranslations as Record<string, unknown>],
] as const;

// Any mention of surge or dynamic pricing, in English or Greek
// ("δυναμική τιμολόγηση" is the Greek the deleted label used).
const SURGE_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'surge', regex: /surge/gi },
  { label: 'dynamic pricing', regex: /dynamic[\s_-]*pric/gi },
  { label: 'δυναμική τιμολόγηση', regex: /δυναμικ\S*[\s_-]+τιμολ/gi },
];

// The one hit AC-5 keeps: the single PayRate.surgePricingPreference field in types.ts.
const ALLOWED = {
  file: 'src/types/types.ts',
  text: 'surgePricingPreference',
  maxCount: 1,
};

// Finds the character range of `export type PayRate = { ... }` in comment-stripped
// code so the single allowed field cannot be reused by another type in types.ts.
function payRateBodySpan(code: string): { start: number; end: number } | null {
  const header = /\bexport\s+type\s+PayRate\s*=\s*\{/.exec(code);
  if (!header) {
    return null;
  }
  const start = header.index + header[0].length - 1;
  let depth = 0;
  for (let i = start; i < code.length; i += 1) {
    if (code[i] === '{') {
      depth += 1;
    } else if (code[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        return { start, end: i };
      }
    }
  }
  return null;
}

function surgeHits(relative: string, source: string): string[] {
  const code = stripComments(relative, source);
  const payRateSpan = relative === ALLOWED.file ? payRateBodySpan(code) : null;
  let allowedUsed = 0;
  const hits: string[] = [];
  for (const { label, regex } of SURGE_PATTERNS) {
    for (const match of code.matchAll(regex)) {
      const index = match.index ?? 0;
      const word =
        /[\w]*$/.exec(code.slice(0, index))![0] +
        /^[\w]*/.exec(code.slice(index))![0];
      const inPayRate =
        payRateSpan !== null &&
        index > payRateSpan.start &&
        index < payRateSpan.end;
      if (
        relative === ALLOWED.file &&
        word === ALLOWED.text &&
        inPayRate &&
        allowedUsed < ALLOWED.maxCount
      ) {
        allowedUsed += 1;
        continue;
      }
      const line = code.slice(0, index).split('\n').length;
      hits.push(`${relative}:${line} ${label} (${word || match[0]})`);
    }
  }
  return hits;
}

const scannedFiles = [
  ...getSourceFiles(srcDir),
  path.join(rootDir, 'App.tsx'),
  path.join(rootDir, 'android/app/src/main/res/values/strings.xml'),
];

describe('Row 259: the dead earning methods list is gone (spec 0074 AC-5)', () => {
  it('constants.ts no longer exports SUPPORTED_EARNING_METHODS', () => {
    expect(constants).not.toHaveProperty('SUPPORTED_EARNING_METHODS');
    expect(Object.keys(constants)).toContain('SUPPORTED_ORDER_PREFERENCES');
  });

  it('no list exported by constants.ts holds an earning method entry, under any name', () => {
    const offenders: string[] = [];
    for (const [exportName, value] of Object.entries(constants)) {
      if (!Array.isArray(value)) {
        continue;
      }
      for (const entry of value) {
        const text = JSON.stringify(entry) ?? '';
        for (const key of REMOVED_KEYS) {
          if (text.includes(`"${key}"`)) {
            offenders.push(`${exportName}: ${key}`);
          }
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('no source file declares or reads the EarningMethod type or the list', () => {
    const offenders: string[] = [];
    for (const file of scannedFiles) {
      const code = stripComments(file, fs.readFileSync(file, 'utf-8'));
      if (/\bEarningMethod\b|\bSUPPORTED_EARNING_METHODS\b/.test(code)) {
        offenders.push(path.relative(rootDir, file));
      }
    }
    expect(offenders).toEqual([]);
  });

  it.each(TABLES)(
    '%s: none of the six deleted keys is left',
    (_lang, table) => {
      const left = REMOVED_KEYS.filter(key =>
        Object.prototype.hasOwnProperty.call(table, key),
      );
      expect(left).toEqual([]);
    },
  );

  it.each(TABLES)(
    '%s: none of the deleted labels came back under another key',
    (lang, table) => {
      const values = Object.values(table).filter(
        (value): value is string => typeof value === 'string',
      );
      const labels: readonly string[] = REMOVED_LABELS[lang];
      const back = labels.filter(label => values.includes(label));
      expect(back).toEqual([]);
    },
  );

  it('no source file reads a deleted key through t()', () => {
    const keys = REMOVED_KEYS.join('|');
    const reads = new RegExp(`['"\`](?:translations:)?(?:${keys})['"\`]`);
    const offenders = scannedFiles
      .filter(
        file => !/localization[\\/](en|el)[\\/]translations\.ts$/.test(file),
      )
      .filter(file =>
        reads.test(stripComments(file, fs.readFileSync(file, 'utf-8'))),
      )
      .map(file => path.relative(rootDir, file));
    expect(offenders).toEqual([]);
  });
});

describe('Row 259, value 5: nothing surge remains in the rider app', () => {
  it('scans every source file, both translation files, types.ts, App.tsx and the Android strings', () => {
    expect(scannedFiles.length).toBeGreaterThan(100);
    for (const required of [
      'src/utilities/constants.ts',
      'src/types/types.ts',
      'src/localization/en/translations.ts',
      'src/localization/el/translations.ts',
      'src/localization/server/en.ts',
      'src/localization/server/el.ts',
      'App.tsx',
      'android/app/src/main/res/values/strings.xml',
    ]) {
      expect(scannedFiles).toContain(path.join(rootDir, required));
    }
  });

  it('no English or Greek text in the app speaks of surge or dynamic pricing', () => {
    const offenders: string[] = [];
    for (const [lang, table] of TABLES) {
      for (const [key, value] of Object.entries(table)) {
        if (typeof value !== 'string') {
          continue;
        }
        for (const { label, regex } of SURGE_PATTERNS) {
          if (value.match(regex)) {
            offenders.push(`${lang}.${key} ${label}: ${value}`);
          }
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('no source file mentions surge or dynamic pricing, but for the PayRate field AC-5 keeps', () => {
    const hits: string[] = [];
    for (const file of scannedFiles) {
      hits.push(
        ...surgeHits(
          path.relative(rootDir, file),
          fs.readFileSync(file, 'utf-8'),
        ),
      );
    }
    expect(hits).toEqual([]);
  });

  describe('the guard itself', () => {
    it.each([
      ['the deleted list entry', `{ id: '3', name: 'surge_pricing' }`],
      ['the English label', `surge_pricing: 'Surge Pricing Preference',`],
      ['the Greek label', `x: 'Προτίμηση για δυναμική τιμολόγηση',`],
      ['a Greek heading in capitals', `x: 'ΔΥΝΑΜΙΚΗ ΤΙΜΟΛΟΓΗΣΗ',`],
      ['an English sentence', `x: 'Dynamic pricing is on tonight',`],
      ['the backend enum value', `const mode = 'SURGE';`],
      ['a surge field outside types.ts', `surgePricingPreference: number;`],
    ])('flags %s', (_case, snippet) => {
      expect(surgeHits('src/screens/Some.tsx', snippet).length).toBeGreaterThan(
        0,
      );
    });

    it('flags a new surge field in types.ts, keeping only surgePricingPreference', () => {
      const types = `export type PayRate = {
  surgePricingPreference: number;
  surgeMultiplier: number;
};`;
      expect(surgeHits(ALLOWED.file, types)).toEqual([
        'src/types/types.ts:3 surge (surgeMultiplier)',
      ]);
    });

    it('flags a second surgePricingPreference added anywhere else in types.ts', () => {
      const types = `export type PayRate = {
  surgePricingPreference: number;
};
export type ExtraRate = {
  surgePricingPreference: number;
};`;
      expect(surgeHits(ALLOWED.file, types)).toEqual([
        'src/types/types.ts:5 surge (surgePricingPreference)',
      ]);
    });

    it('flags a duplicate surgePricingPreference inside PayRate in types.ts', () => {
      const types = `export type PayRate = {
  surgePricingPreference: number;
  surgePricingPreference: number;
};`;
      expect(surgeHits(ALLOWED.file, types)).toEqual([
        'src/types/types.ts:3 surge (surgePricingPreference)',
      ]);
    });

    it('flags surgePricingPreference in types.ts when it is outside PayRate', () => {
      const types = `export type OtherRate = {
  surgePricingPreference: number;
};
export type PayRate = {
  surgePricingPreference: number;
};`;
      expect(surgeHits(ALLOWED.file, types)).toEqual([
        'src/types/types.ts:2 surge (surgePricingPreference)',
      ]);
    });

    it('flags a surge word after a URL in strings.xml, while ignoring <!-- --> comments', () => {
      const xml = `<resources>
  <!-- Row 259: surge pricing (δυναμική τιμολόγηση) was removed -->
  <string name="help_url">https://example.com/surge</string>
</resources>`;
      expect(
        surgeHits('android/app/src/main/res/values/strings.xml', xml),
      ).toEqual([
        'android/app/src/main/res/values/strings.xml:3 surge (surge)',
      ]);
    });

    it('ignores multi-line <!-- --> comments in strings.xml', () => {
      const xml = `<resources>
  <!--
    Row 259: surge pricing was removed.
    https://example.com/surge
  -->
  <string name="app_name">OpenCourier</string>
</resources>`;
      expect(
        surgeHits('android/app/src/main/res/values/strings.xml', xml),
      ).toEqual([]);
    });

    it('lets a comment about the removal through', () => {
      const code = `// Row 259: surge pricing (δυναμική τιμολόγηση) was removed.
/* SURGE is gone */
export const A = 1;`;
      expect(surgeHits('src/screens/Some.tsx', code)).toEqual([]);
    });
  });
});
