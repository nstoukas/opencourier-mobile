import fs from 'fs';
import path from 'path';
import enTranslations from '@app/localization/en/translations';
import elTranslations from '@app/localization/el/translations';

// Scope row 223 guard:
// Fails if any non-test source file under src/ (or App.tsx):
//   1. Asks for card or US bank routing details again (card number, CVV/CVC, MM/YY,
//      routing number, zip code, or the deleted PaymentMethods/PaymentTabs screen), OR
//   2. Wires a Save button to a no-op onPress handler (e.g. `onPress={() => undefined}`
//      or `onPress={() => {}}`).

const rootDir = path.resolve(__dirname, '../..');
const srcDir = path.resolve(__dirname, '..');

function getSourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...getSourceFiles(full));
    } else if (
      /\.(ts|tsx|js|jsx)$/.test(entry.name) &&
      !/\.test\.(ts|tsx|js|jsx)$/.test(entry.name)
    ) {
      files.push(full);
    }
  }
  return files;
}

// Removes // and /* */ comments while leaving string literals intact so explanatory
// comments about row 223 never cause false positives.
export function stripComments(source: string): string {
  return source.replace(
    /('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`)|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,
    (match, quoted) => (quoted ? match : match.replace(/[^\n]/g, ' ')),
  );
}

// Extracts every JSX opening tag (e.g. `<Button ... />` or `<Pressable ...>`) by tracking
// quotes and `{ ... }` brace depth, so an arrow function's `=>` inside a prop never cuts a tag short.
export function extractJsxOpeningTags(code: string): string[] {
  const tags: string[] = [];
  const tagStart = /<([A-Z][\w.]*)(?=[\s/>])/g;
  let match: RegExpExecArray | null;

  while ((match = tagStart.exec(code)) !== null) {
    let i = match.index + match[0].length;
    let braceDepth = 0;
    let quote: string | null = null;

    while (i < code.length) {
      const ch = code[i];
      if (quote) {
        if (ch === '\\') {
          i += 2;
          continue;
        }
        if (ch === quote) {
          quote = null;
        }
        i += 1;
        continue;
      }

      if (ch === "'" || ch === '"' || ch === '`') {
        quote = ch;
        i += 1;
        continue;
      }

      if (ch === '{') {
        braceDepth += 1;
        i += 1;
        continue;
      }

      if (ch === '}') {
        braceDepth = Math.max(0, braceDepth - 1);
        i += 1;
        continue;
      }

      if (ch === '>' && braceDepth === 0) {
        tags.push(code.slice(match.index, i + 1));
        break;
      }

      i += 1;
    }
  }

  return tags;
}

const CARD_OR_PAYMENT_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  // Text keys removed in row 223.
  { label: 'card_number key', regex: /\bcard_number\b/ },
  { label: 'routing_number key', regex: /\brouting_number\b/ },
  { label: 'zip_code key', regex: /\bzip_code\b/ },
  { label: 'payment_methods key', regex: /\bpayment_methods\b/ },
  { label: 'payout_method key', regex: /\bpayout_method\b/ },
  { label: 'direct_debit key', regex: /\bdirect_debit\b/ },
  // Deleted screen, component, and enum names.
  { label: 'PaymentMethods symbol', regex: /\bPaymentMethods\b/ },
  { label: 'PaymentTabs symbol', regex: /\bPaymentTabs\b/ },
  { label: 'PaymentTabItem symbol', regex: /\bPaymentTabItem\b/ },
  {
    label: 'Payout route',
    regex: /\b(?:TabScreens|MainScreens)\s*\.\s*Payout\b/,
  },
  // Hardcoded card-field placeholders or string literals (EN and EL).
  {
    label: 'CVV/CVC field string',
    regex: /(['"`])[^'"`\n]*\b(?:CVV|CVC)\b[^'"`\n]*\1/i,
  },
  {
    label: 'MM/YY expiry placeholder',
    regex: /(['"`])[^'"`\n]*\bMM\s*\/\s*YY(?:YY)?\b[^'"`\n]*\1/i,
  },
  {
    label: 'card number string',
    regex: /(['"`])[^'"`\n]*(?:\bcard\s+number\b|Αριθμός\s+κάρτας)[^'"`\n]*\1/i,
  },
  {
    label: 'routing number string',
    regex:
      /(['"`])[^'"`\n]*(?:\brouting\s+number\b|Κωδικός\s+τράπεζας)[^'"`\n]*\1/i,
  },
  {
    label: 'ZIP code string',
    regex: /(['"`])[^'"`\n]*\bzip\s+code\b[^'"`\n]*\1/i,
  },
];

export function findCardOrPaymentFieldUses(source: string): string[] {
  const code = stripComments(source);
  const found: string[] = [];
  for (const { label, regex } of CARD_OR_PAYMENT_PATTERNS) {
    if (regex.test(code)) {
      found.push(label);
    }
  }
  return found;
}

// A prop identifying a Save button, via translation key or literal label (EN / EL).
const SAVE_BUTTON_PROP =
  /\b(?:title|label|accessibilityLabel)\s*=\s*(?:\{[^}]*['"`](?:translations:)?save['"`][^}]*\}|['"`]\s*(?:Save|Αποθήκευση)\s*['"`])/i;

// An onPress prop wired to a function that does nothing (returns undefined/null/void or empty body).
const NO_OP_ON_PRESS =
  /\bonPress\s*=\s*\{\s*(?:(?:async\s+)?(?:\([^)]*\)|[\w$]+)\s*=>\s*(?:undefined|null|void\s+0|\{\s*(?:return(?:\s+(?:undefined|null|void\s+0))?\s*;?\s*)?\})|(?:async\s+)?function(?:\s+[\w$]+)?\s*\([^)]*\)\s*\{\s*(?:return(?:\s+(?:undefined|null|void\s+0))?\s*;?\s*)?\})\s*\}/;

export function findNoOpSaveButtons(source: string): string[] {
  const code = stripComments(source);
  const violations: string[] = [];
  for (const tag of extractJsxOpeningTags(code)) {
    if (SAVE_BUTTON_PROP.test(tag) && NO_OP_ON_PRESS.test(tag)) {
      violations.push(tag.replace(/\s+/g, ' ').trim());
    }
  }
  return violations;
}

const REMOVED_TRANSLATION_KEYS = [
  'payment_methods',
  'routing_number',
  'account_number',
  'card_number',
  'zip_code',
  'payout_method',
  'bank',
  'direct_debit',
];

describe('Payout screen & card-fields guard (scope row 223)', () => {
  const sourceFiles = [
    ...getSourceFiles(srcDir),
    path.join(rootDir, 'App.tsx'),
  ];

  it('scans a substantial number of source files including More, the tabs, and translations', () => {
    expect(sourceFiles.length).toBeGreaterThan(60);
    for (const file of [
      'screens/More/More.tsx',
      'components/SettingRow/SettingRow.tsx',
      'components/TabBar/TabBar.tsx',
      'navigation/tabs/TabNavigation.tsx',
      'navigation/tabs/types.ts',
    ]) {
      expect(sourceFiles).toContain(path.join(srcDir, file));
    }
    expect(sourceFiles).toContain(
      path.join(srcDir, 'localization/en/translations.ts'),
    );
    expect(sourceFiles).toContain(
      path.join(srcDir, 'localization/el/translations.ts'),
    );
    expect(sourceFiles).toContain(path.join(rootDir, 'App.tsx'));
  });

  it('no non-test source file under src/ or App.tsx asks for card details or US routing fields', () => {
    const violations: string[] = [];
    for (const file of sourceFiles) {
      const relative = path.relative(rootDir, file);
      const content = fs.readFileSync(file, 'utf-8');
      const matches = findCardOrPaymentFieldUses(content);
      if (matches.length > 0) {
        violations.push(`${relative}: ${matches.join(', ')}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('no non-test source file under src/ or App.tsx wires a Save button to a no-op onPress', () => {
    const violations: string[] = [];
    for (const file of sourceFiles) {
      const relative = path.relative(rootDir, file);
      const content = fs.readFileSync(file, 'utf-8');
      const noOps = findNoOpSaveButtons(content);
      for (const snippet of noOps) {
        violations.push(`${relative}: ${snippet}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('both English and Greek translations omit the eight removed payout/card keys and mention no CVV or card fields', () => {
    for (const [lang, table] of [
      ['en', enTranslations],
      ['el', elTranslations],
    ] as const) {
      for (const key of REMOVED_TRANSLATION_KEYS) {
        expect(Object.prototype.hasOwnProperty.call(table, key)).toBe(false);
      }
      for (const [key, value] of Object.entries(table)) {
        if (typeof value !== 'string') {
          continue;
        }
        expect(value).not.toMatch(/\b(?:CVV|CVC)\b/i);
        expect(value).not.toMatch(/\bMM\s*\/\s*YY(?:YY)?\b/i);
        expect(`${lang}.${key}: ${value}`).not.toMatch(
          /\b(?:card\s+number|routing\s+number)\b|Αριθμός\s+κάρτας|Κωδικός\s+τράπεζας/i,
        );
      }
    }
  });

  describe('guard helper behavior checks', () => {
    it('allows wired Save buttons, non-save no-ops, and comments about row 223', () => {
      const cleanSource = `
        // Row 223: the old PaymentMethods screen asked for CVV, MM/YY, card_number,
        // routing_number, and had <Button title={t('translations:save')} onPress={() => undefined} />.
        export const GoodScreen = ({ onSave }: { onSave: () => void }) => (
          <>
            <ProfileBadge onPress={() => undefined} />
            <Button
              style={{ marginTop: 16 }}
              title={t('translations:save')}
              onPress={onSave}
            />
          </>
        );
      `;
      expect(findCardOrPaymentFieldUses(cleanSource)).toEqual([]);
      expect(findNoOpSaveButtons(cleanSource)).toEqual([]);
    });

    it.each([
      ['card_number text key', `placeholder={t('translations:card_number')}`],
      [
        'routing_number text key',
        `placeholder={t('translations:routing_number')}`,
      ],
      ['zip_code text key', `placeholder={t('translations:zip_code')}`],
      ['CVV placeholder', `<TextField placeholder="CVV" />`],
      ['MM/YY placeholder', `<TextField placeholder="MM/YY" />`],
      ['English card number label', `<TextField placeholder="Card Number" />`],
      ['Greek card number label', `<TextField placeholder="Αριθμός κάρτας" />`],
      ['PaymentMethods component', `export const PaymentMethods = () => null;`],
    ])('flags %s', (_case, snippet) => {
      expect(findCardOrPaymentFieldUses(snippet).length).toBeGreaterThan(0);
    });

    it.each([
      [
        'Button with translations:save and () => undefined',
        `<Button style={styles.buttonSave} title={t('translations:save')} onPress={() => undefined} />`,
      ],
      [
        'Button with translations:save and () => {}',
        `<Button title={t('translations:save')} onPress={() => {}} />`,
      ],
      [
        'Button with onPress before title and nested style braces',
        `<Button onPress={() => null} style={{ marginTop: 22 }} title={t('translations:save')} />`,
      ],
      [
        'Button with literal Save title and () => void 0',
        `<Button title="Save" onPress={() => void 0} />`,
      ],
      [
        'Button with Greek Save title and empty function()',
        `<Button title="Αποθήκευση" onPress={function() {}} />`,
      ],
    ])('flags no-op Save button: %s', (_case, snippet) => {
      expect(findNoOpSaveButtons(snippet)).toHaveLength(1);
    });

    it('flags both card fields and the no-op Save button in the deleted PaymentMethods screen', () => {
      const restoredScreen = `
        export const PaymentMethods = () => (
          <>
            <TextField placeholder={t('translations:routing_number')} />
            <TextField placeholder={t('translations:card_number')} />
            <TextField placeholder="MM/YY" />
            <TextField placeholder="CVV" />
            <TextField placeholder={t('translations:zip_code')} />
            <Button
              style={styles.buttonSave}
              title={t('translations:save')}
              onPress={() => undefined}
            />
          </>
        );
      `;
      const fieldViolations = findCardOrPaymentFieldUses(restoredScreen);
      expect(fieldViolations).toEqual(
        expect.arrayContaining([
          'card_number key',
          'routing_number key',
          'zip_code key',
          'PaymentMethods symbol',
          'CVV/CVC field string',
          'MM/YY expiry placeholder',
        ]),
      );
      expect(findNoOpSaveButtons(restoredScreen)).toHaveLength(1);
    });
  });
});
