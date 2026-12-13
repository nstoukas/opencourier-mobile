import fs from 'fs';
import path from 'path';
import {
  assertBackendFilesPresent,
  resolveBackendLocation,
  warnBackendAbsentOnce,
} from '../testing/backendCopies';
import i18n from '@app/localization/i18n';
import en from '@app/localization/en/translations';
import el from '@app/localization/el/translations';
import { serverEn } from '@app/localization/server/en';
import { serverEl } from '@app/localization/server/el';
import { complaintFindingKey } from './complaints';

// Row 267 (spec 0075): the app's copy of the finding codes, their words in both languages, and the
// three new server sentences. The review's ruling: a missing or misspelled finding word would fall back
// to "Outcome" in silence, so every value is pinned here, and the codes are checked against the backend.

const APP_TYPES_FILE = path.resolve(__dirname, '../types/types.ts');

// The members of `export type ComplaintFinding = 'A' | 'B' | ...;` in the app's types file.
const appFindingCodes = (): string[] => {
  const source = fs.readFileSync(APP_TYPES_FILE, 'utf-8');
  const block = source.match(/export type ComplaintFinding\s*=([^;]*);/);
  if (!block) {
    throw new Error(`ComplaintFinding type not found in ${APP_TYPES_FILE}`);
  }
  return Array.from(block[1].matchAll(/'([A-Z_]+)'/g), m => m[1]);
};

// The values of `enum EnumComplaintFinding { ... }` in the backend's Prisma schema.
const backendFindingCodes = (schemaSource: string): string[] => {
  const block = schemaSource.match(/enum EnumComplaintFinding\s*\{([^}]*)\}/);
  if (!block) {
    throw new Error('enum EnumComplaintFinding not found in schema.prisma');
  }
  return block[1]
    .split('\n')
    .map(line => line.replace(/\/\/.*$/, '').trim())
    .filter(Boolean);
};

const FINDING_WORDS = {
  NO_FAULT: { en: 'No fault', el: 'Χωρίς υπαιτιότητα' },
  UPHELD: { en: 'Upheld', el: 'Βάσιμη' },
  UNCLEAR: { en: 'Unclear', el: 'Αδιευκρίνιστη' },
} as const;

describe('Complaint findings: words, codes and sentences (row 267, spec 0075)', () => {
  afterAll(async () => {
    await i18n.changeLanguage('el');
  });

  it('the app knows exactly the three findings No fault, Upheld, Unclear', () => {
    expect(appFindingCodes()).toEqual(['NO_FAULT', 'UPHELD', 'UNCLEAR']);
  });

  it.each(Object.entries(FINDING_WORDS))(
    '%s is worded exactly in English and in Greek through its key',
    async (code, words) => {
      const key = complaintFindingKey(code);
      expect(key).toBe(`translations:complaint_finding_${code}`);
      expect(i18n.getFixedT('en')(key)).toBe(words.en);
      expect(i18n.getFixedT('el')(key)).toBe(words.el);
      // The Greek file has its own word (not the English fallback).
      expect((el as Record<string, string>)[`complaint_finding_${code}`]).toBe(
        words.el,
      );
      expect((en as Record<string, string>)[`complaint_finding_${code}`]).toBe(
        words.en,
      );
    },
  );

  it('the three new server sentences are copied word for word in both languages (AC-2)', () => {
    const enErr = serverEn.server.error as Record<string, string>;
    const elErr = serverEl.server.error as Record<string, string>;
    expect(enErr.COMPLAINT_FINDING).toBe('Choose a finding.');
    expect(elErr.COMPLAINT_FINDING).toBe('Επιλέξτε εύρημα.');
    expect(enErr.COMPLAINT_UPHELD_NOTE).toBe(
      'An upheld complaint needs a note saying why.',
    );
    expect(elErr.COMPLAINT_UPHELD_NOTE).toBe(
      'Μια βάσιμη καταγγελία χρειάζεται σημείωμα με την αιτία.',
    );
    expect(enErr.COMPLAINT_NOTE_LENGTH).toBe(
      'Write the note in 1 to 1000 characters.',
    );
    expect(elErr.COMPLAINT_NOTE_LENGTH).toBe(
      'Γράψτε το σημείωμα σε 1 έως 1000 χαρακτήρες.',
    );
  });

  it('the old COMPLAINT_OUTCOME_LENGTH sentence is gone from both languages', () => {
    expect(serverEn.server.error).not.toHaveProperty(
      'COMPLAINT_OUTCOME_LENGTH',
    );
    expect(serverEl.server.error).not.toHaveProperty(
      'COMPLAINT_OUTCOME_LENGTH',
    );
  });

  describe('against the backend', () => {
    const location = resolveBackendLocation();
    const schemaFile = path.join(location.backendDir, 'prisma/schema.prisma');

    it("the app's findings are exactly the backend's EnumComplaintFinding, and each has words in both languages", () => {
      if (location.shouldSkip) {
        warnBackendAbsentOnce(
          location.backendDir,
          'the complaint finding parity',
        );
        return;
      }
      assertBackendFilesPresent(location, [
        {
          missingMessage: 'Backend Prisma schema missing: schema.prisma',
          filePath: schemaFile,
        },
      ]);
      const backend = backendFindingCodes(fs.readFileSync(schemaFile, 'utf-8'));

      expect([...appFindingCodes()].sort()).toEqual([...backend].sort());
      for (const code of backend) {
        const key = complaintFindingKey(code);
        expect(i18n.exists(key, { lng: 'en', fallbackLng: false } as any)).toBe(
          true,
        );
        expect(
          (el as Record<string, string>)[`complaint_finding_${code}`],
        ).toBeTruthy();
      }
    });
  });
});
