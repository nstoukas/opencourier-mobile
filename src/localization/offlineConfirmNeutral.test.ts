import i18n from './i18n';
import en from './en/translations';
import el from './el/translations';

// Scope row 224 (binding value 4): Going Offline asks nothing of the rider.
// Guard over both English and Greek translation files so the removed coercive copy
// ("Switching often disrupts orders. Stay online for smooth operations." and its Greek
// counterpart or close variants) cannot return anywhere in the app's translations.

// Patterns forbidden in EVERY translation entry (including button labels).
const ALWAYS_FORBIDDEN_PATTERNS: RegExp[] = [
  /switching\s+often/i,
  /disrupts?\s+orders?/i,
  /smooth\s+operations?/i,
  /stay\s+online\s+for/i,
  /please\s+stay\s+online/i,
  /remain\s+online/i,
  /συχνές\s+αλλαγές/iu,
  /διαταράσσ/iu,
  /ομαλή\s+λειτουργία/iu,
  /μείνε(?:τε)?\s+σε\s+σύνδεση/iu,
  /παραμείνε(?:τε)?\s+σε\s+σύνδεση/iu,
];

// Patterns forbidden in every translation entry except `stay_online`, which is the
// two-word action button on the Last Call home card that lets a rider cancel Last Call.
const STAY_ONLINE_PHRASE_PATTERNS: RegExp[] = [
  /stay\s+online/i,
  /παραμονή\s+σε\s+σύνδεση/iu,
];

// Keys shown on the Offline confirmation dialog (none may carry any exception).
const OFFLINE_CONFIRM_KEYS = [
  'going_offline',
  'offline_no_new_offers',
  'go_offline',
] as const;

// Recursively flattens a translation object (including nested sections) into [key, value] pairs.
function flattenTranslationStrings(
  node: unknown,
  prefix = '',
): Array<[string, string]> {
  const entries: Array<[string, string]> = [];
  if (typeof node === 'object' && node !== null) {
    for (const [key, value] of Object.entries(node)) {
      const fullKey = prefix ? `${prefix}.${key}` : key;
      if (typeof value === 'string') {
        entries.push([fullKey, value]);
      } else if (typeof value === 'object' && value !== null) {
        entries.push(...flattenTranslationStrings(value, fullKey));
      }
    }
  }
  return entries;
}

// Returns every [key, value] pair that violates the row 224 neutral-offline rule.
function findCoerciveOfflineWording(
  entries: Array<[string, string]>,
): Array<{ key: string; value: string; pattern: string }> {
  const violations: Array<{ key: string; value: string; pattern: string }> = [];
  for (const [key, value] of entries) {
    const patterns =
      key === 'stay_online'
        ? ALWAYS_FORBIDDEN_PATTERNS
        : [...ALWAYS_FORBIDDEN_PATTERNS, ...STAY_ONLINE_PHRASE_PATTERNS];

    for (const pattern of patterns) {
      if (pattern.test(value)) {
        violations.push({ key, value, pattern: pattern.toString() });
        break;
      }
    }
  }
  return violations;
}

describe('Offline confirm translations guard (row 224, value 4)', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('replaces switching_disrupts_orders with offline_no_new_offers in both languages', () => {
    // The old key must be gone so no caller can accidentally bring back the old sentence.
    expect(en).not.toHaveProperty('switching_disrupts_orders');
    expect(el).not.toHaveProperty('switching_disrupts_orders');

    // The new key must say only what going Offline does.
    expect(en.offline_no_new_offers).toBe("You won't get new offers.");
    expect(el.offline_no_new_offers).toBe('Δεν θα λαμβάνετε νέες προτάσεις.');
  });

  it('resolves offline_no_new_offers to the exact neutral sentence via i18n in en and el', async () => {
    await i18n.changeLanguage('en');
    expect(i18n.t('translations:offline_no_new_offers')).toBe(
      "You won't get new offers.",
    );

    await i18n.changeLanguage('el');
    expect(i18n.t('translations:offline_no_new_offers')).toBe(
      'Δεν θα λαμβάνετε νέες προτάσεις.',
    );
  });

  it('keeps every Offline confirmation line neutral in English and Greek', () => {
    const allPatterns = [
      ...ALWAYS_FORBIDDEN_PATTERNS,
      ...STAY_ONLINE_PHRASE_PATTERNS,
    ];

    for (const key of OFFLINE_CONFIRM_KEYS) {
      for (const [lang, dict] of [
        ['en', en],
        ['el', el],
      ] as const) {
        const text = dict[key];
        expect(typeof text).toBe('string');
        for (const pattern of allPatterns) {
          expect({ lang, key, text }).not.toEqual(
            expect.objectContaining({
              text: expect.stringMatching(pattern),
            }),
          );
        }
      }
    }
  });

  it('contains no wording in en/translations.ts that asks the rider to stay online or says switching disrupts orders', () => {
    const entries = flattenTranslationStrings(en);
    // Sanity check: confirm the scanner actually inspected the full translation file.
    expect(entries.length).toBeGreaterThan(100);

    // Pin the single allowed Last Call button label so it cannot turn into a persuasive line.
    expect(en.stay_online).toBe('Stay Online');

    expect(findCoerciveOfflineWording(entries)).toEqual([]);
  });

  it('contains no wording in el/translations.ts that asks the rider to stay online or says switching disrupts orders', () => {
    const entries = flattenTranslationStrings(el);
    // Sanity check: confirm the scanner actually inspected the full translation file.
    expect(entries.length).toBeGreaterThan(100);

    // Pin the single allowed Last Call button label so it cannot turn into a persuasive line.
    expect(el.stay_online).toBe('Παραμονή σε σύνδεση');

    expect(findCoerciveOfflineWording(entries)).toEqual([]);
  });

  it('flags the old English and Greek sentences and close variants if reintroduced', () => {
    const badSamples: Array<[string, string]> = [
      [
        'switching_disrupts_orders',
        'Switching often disrupts orders. Stay online for smooth operations.',
      ],
      [
        'switching_disrupts_orders',
        'Οι συχνές αλλαγές διαταράσσουν τις παραγγελίες. Μείνετε σε σύνδεση για ομαλή λειτουργία.',
      ],
      ['offline_no_new_offers', 'Stay online'],
      ['offline_no_new_offers', 'Μείνετε σε σύνδεση'],
      [
        'offline_no_new_offers',
        'Μείνε σε σύνδεση για περισσότερες παραγγελίες',
      ],
      ['offline_no_new_offers', 'Παραμείνετε σε σύνδεση'],
      ['other_key', 'Switching disrupts orders'],
    ];

    for (const sample of badSamples) {
      expect(findCoerciveOfflineWording([sample]).length).toBeGreaterThan(0);
    }

    // Neutral replacements must pass cleanly.
    expect(
      findCoerciveOfflineWording([
        ['offline_no_new_offers', "You won't get new offers."],
        ['offline_no_new_offers', 'Δεν θα λαμβάνετε νέες προτάσεις.'],
      ]),
    ).toEqual([]);
  });
});
