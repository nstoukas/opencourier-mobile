import fs from 'fs';
import path from 'path';
import os from 'os';
import vm from 'vm';
import ts from 'typescript';
import {
  assertBackendFilesPresent,
  BackendLocationOptions,
  resolveBackendLocation,
  warnBackendAbsentOnce,
} from '../testing/backendCopies';
import en from './en/translations';
import el from './el/translations';
import { serverEn } from './server/en';
import { serverEl } from './server/el';
import {
  EVENT_MESSAGE_CODES,
  EVENT_PART_CODES,
} from '@app/types/event-messages';

// Extracts interpolation placeholders like {{count}} or {{readyAt, clock}} -> 'count', 'readyAt'
const extractPlaceholders = (text: string): string[] => {
  const matches = text.match(/\{\{([^}]+)\}\}/g) || [];
  return matches.map(m => m.slice(2, -2).trim().split(',')[0].trim()).sort();
};

// Every leaf of a nested translation object as `a.b.c` -> string.
// Note: leaves() keeps string values only; the per-group toEqual assertions catch any other value types.
function leaves(node: unknown, prefix = ''): Map<string, string> {
  const found = new Map<string, string>();
  if (typeof node === 'object' && node !== null) {
    for (const [key, value] of Object.entries(node)) {
      const name = prefix ? `${prefix}.${key}` : key;
      if (typeof value === 'object' && value !== null) {
        // Collect leaf nodes from sub-objects using forEach to avoid downlevelIteration issues
        leaves(value, name).forEach((subVal, subKey) => {
          found.set(subKey, subVal);
        });
      } else if (typeof value === 'string') {
        found.set(name, value);
      }
    }
  }
  return found;
}

interface DifferenceReport {
  missingInApp: string[];
  extraInApp: string[];
  mismatches: Array<{ code: string; backend: string; app: string }>;
}

// Compares flattened key-value leaves between backend and mobile translations
function compareLeaves(
  backendLeaves: Map<string, string>,
  appLeaves: Map<string, string>,
): DifferenceReport {
  const backendKeys = Array.from(backendLeaves.keys()).sort();
  const appKeys = Array.from(appLeaves.keys()).sort();

  const missingInApp = backendKeys.filter(k => !appLeaves.has(k));
  const extraInApp = appKeys.filter(k => !backendLeaves.has(k));
  const mismatches: Array<{ code: string; backend: string; app: string }> = [];

  for (const key of backendKeys) {
    if (appLeaves.has(key)) {
      const bVal = backendLeaves.get(key);
      const aVal = appLeaves.get(key);
      if (bVal !== aVal) {
        mismatches.push({
          code: key,
          backend: bVal ?? '',
          app: aVal ?? '',
        });
      }
    }
  }

  return { missingInApp, extraInApp, mismatches };
}

// Runs the transpiled file in a bare context (no require): this executes the co-op's own backend file
// and is not a security boundary. It is fine while the backend's files are plain data; if the evaluated
// file calls require (a value import), the test fails with a clear message naming the file, not a bare
// ReferenceError.
function loadTypeScriptFile<T = Record<string, unknown>>(filePath: string): T {
  const code = fs.readFileSync(filePath, 'utf-8');
  // Transpile TypeScript source down to CommonJS JavaScript
  const js = ts.transpileModule(code, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;
  const exportsObj: Record<string, unknown> = {};
  const moduleObj = { exports: exportsObj };
  const customRequire = (id: string) => {
    throw new Error(
      `Evaluating ${filePath} attempted to call require('${id}'). ` +
        'This loader runs the co-op plain data files and does not support value imports.',
    );
  };
  const context = vm.createContext({
    exports: exportsObj,
    module: moduleObj,
    require: customRequire,
  });
  try {
    vm.runInContext(js, context);
  } catch (err: any) {
    if (
      err &&
      err.message &&
      err.message.includes('attempted to call require')
    ) {
      throw err;
    }
    throw new Error(
      `Failed to evaluate ${filePath}: ${err ? err.message : String(err)}`,
    );
  }
  // Type assertion: trust the exported module shape for test comparison
  return moduleObj.exports as T;
}

// Where the backend's three localization files are, under the shared skip rules
// (src/testing/backendCopies.ts). Each BACKEND_*_PATH points at one file directly (a scratch copy in a test).
function getBackendPaths(options?: BackendLocationOptions) {
  const env = options?.env ?? process.env;
  const location = resolveBackendLocation({
    ...options,
    env,
    fileOverrideVars: [
      'BACKEND_EN_PATH',
      'BACKEND_EL_PATH',
      'BACKEND_MESSAGES_PATH',
    ],
  });
  const { backendDir } = location;
  return {
    ...location,
    backendEnPath:
      env.BACKEND_EN_PATH || path.join(backendDir, 'src/localization/en.ts'),
    backendElPath:
      env.BACKEND_EL_PATH || path.join(backendDir, 'src/localization/el.ts'),
    backendMessagesPath:
      env.BACKEND_MESSAGES_PATH ||
      path.join(backendDir, 'src/shared-types/event-messages.ts'),
  };
}

// Verifies required backend files exist; only checks directory existence when paths are derived from it.
function assertBackendFilesExist(paths: ReturnType<typeof getBackendPaths>) {
  assertBackendFilesPresent(
    paths,
    (
      [
        ['en.ts', paths.backendEnPath],
        ['el.ts', paths.backendElPath],
        ['event-messages.ts', paths.backendMessagesPath],
      ] as const
    ).map(([name, filePath]) => ({
      missingMessage: `Backend localization file missing: ${name}`,
      filePath,
    })),
  );
}

describe('Translation Parity and Completeness Guard (spec 0054, AC-8)', () => {
  const enKeys = Object.keys(en);
  const elKeys = Object.keys(el);

  it('contains the same set of keys in Greek and English translation files', () => {
    const missingInEl = enKeys.filter(k => !(k in el));
    const extraInEl = elKeys.filter(k => !(k in en));

    expect(missingInEl).toEqual([]);
    expect(extraInEl).toEqual([]);
    expect(elKeys.length).toBe(enKeys.length);
    expect(enKeys.length).toBeGreaterThan(1000);
  });

  // Row 137: the item size words and the minutes wording came in, in both languages; Support left both.
  describe('row 137 keys', () => {
    const enMap = en as Record<string, string>;
    const elMap = el as Record<string, string>;

    it('both languages have the three item size words and the minutes wording', () => {
      expect(enMap.item_size_SMALL).toBe('Small');
      expect(enMap.item_size_MEDIUM).toBe('Medium');
      expect(enMap.item_size_LARGE).toBe('Large');
      expect(elMap.item_size_SMALL).toBe('Μικρό');
      expect(elMap.item_size_MEDIUM).toBe('Μεσαίο');
      expect(elMap.item_size_LARGE).toBe('Μεγάλο');
      expect(enMap.work_duration_minutes).toBe('{{minutes}} min');
      expect(elMap.work_duration_minutes).toBe('{{minutes}} λ.');
    });

    it('neither language keeps a "support" key or a Support label', () => {
      expect(enKeys).not.toContain('support');
      expect(elKeys).not.toContain('support');
      expect(enKeys.filter(k => /support/i.test(k))).toEqual([]);
      expect(elKeys.filter(k => /support/i.test(k))).toEqual([]);
      expect(Object.values(enMap).filter(v => /^support$/i.test(v))).toEqual(
        [],
      );
      expect(Object.values(elMap).filter(v => /^υποστήριξη$/i.test(v))).toEqual(
        [],
      );
    });
  });

  // Row 156 + Spec 0084 (row 309): Location off warning notice and home design translations.
  describe('row 156 and spec 0084 keys', () => {
    const enMap = en as Record<string, string>;
    const elMap = el as Record<string, string>;

    it('both languages define the updated location off notice words (spec 0084)', () => {
      expect(enMap.location_off_banner).toBe('Location is off');
      expect(elMap.location_off_banner).toBe('Η τοποθεσία είναι κλειστή');

      expect(enMap.location_off_turn_on).toBe('Tap to turn it on');
      expect(elMap.location_off_turn_on).toBe('Πατήστε για άνοιγμα');
    });

    it('both languages define every spec 0084 home panel, duration, and notice key', () => {
      expect(enMap.work_duration_hours).toBe('{{hours}} h {{minutes}} min');
      expect(elMap.work_duration_hours).toBe('{{hours}} ώρ. {{minutes}} λ.');
      expect(enMap.slide_to_online).toBe('Slide to go online');
      expect(elMap.slide_to_online).toBe('Σύρετε για σύνδεση');
      expect(enMap.offline_panel_title).toBe('You are offline');
      expect(elMap.offline_panel_title).toBe('Εκτός σύνδεσης');
      expect(enMap.weak_signal_title).toBe('Weak GPS signal');
      expect(elMap.weak_signal_title).toBe('Αδύναμο σήμα GPS');
      expect(enMap.weak_signal_line).toBe('You may be {{metres}} m off');
      expect(elMap.weak_signal_line).toBe(
        'Η θέση σας μπορεί να απέχει {{metres}} μ.',
      );
      expect(enMap.connection_off).toBe('No connection');
      expect(elMap.connection_off).toBe('Χωρίς σύνδεση');
      expect(enMap.connection_retrying).toBe('Trying again');
      expect(elMap.connection_retrying).toBe('Γίνεται νέα προσπάθεια');
      expect(enMap.connection_reopen).toBe('Open the app again');
      expect(elMap.connection_reopen).toBe('Ανοίξτε ξανά την εφαρμογή');
      expect(enMap.connection_steps_waiting_one).toBe(
        '{{count}} step will send by itself',
      );
      expect(enMap.connection_steps_waiting_other).toBe(
        '{{count}} steps will send by themselves',
      );
      expect(elMap.connection_steps_waiting_one).toBe(
        '{{count}} βήμα θα σταλεί μόνο του',
      );
      expect(elMap.connection_steps_waiting_other).toBe(
        '{{count}} βήματα θα σταλούν μόνα τους',
      );
      expect(enMap.route_navigation_works).toBe('Navigation still works');
      expect(elMap.route_navigation_works).toBe('Η πλοήγηση δουλεύει κανονικά');
      expect(enMap.notices_less).toBe('Less');
      expect(elMap.notices_less).toBe('Λιγότερα');
      expect(enMap.shift_banner_on).toBe('On shift until {{time}}');
      expect(elMap.shift_banner_on).toBe('Σε βάρδια έως {{time}}');
      expect(enMap.shift_banner_free).toBe('Free, no shift');
      expect(elMap.shift_banner_free).toBe('Εκτός βάρδιας, ελεύθερη ώρα');
    });
  });

  it('contains no empty or whitespace-only translation strings in English', () => {
    for (const [_key, value] of Object.entries(en)) {
      expect(typeof value).toBe('string');
      expect((value as string).trim().length).toBeGreaterThan(0);
    }
  });

  it('contains no empty or whitespace-only translation strings in Greek', () => {
    for (const [_key, value] of Object.entries(el)) {
      expect(typeof value).toBe('string');
      expect((value as string).trim().length).toBeGreaterThan(0);
    }
  });

  it('matches interpolation placeholders between English and Greek for every key', () => {
    const mismatches: Array<{ key: string; en: string[]; el: string[] }> = [];

    for (const key of enKeys) {
      const enVal = (en as any)[key];
      const elVal = (el as any)[key];
      if (typeof enVal === 'string' && typeof elVal === 'string') {
        const enPlaceholders = extractPlaceholders(enVal);
        const elPlaceholders = extractPlaceholders(elVal);
        if (JSON.stringify(enPlaceholders) !== JSON.stringify(elPlaceholders)) {
          mismatches.push({ key, en: enPlaceholders, el: elPlaceholders });
        }
      }
    }

    expect(mismatches).toEqual([]);
  });

  describe('server texts parity (event messages, parts, errors)', () => {
    const serverEnEvents = serverEn.server.event as Record<string, string>;
    const serverElEvents = serverEl.server.event as Record<string, string>;
    const serverEnParts = serverEn.server.eventPart as Record<string, string>;
    const serverElParts = serverEl.server.eventPart as Record<string, string>;
    const serverEnErrors = serverEn.server.error as Record<string, string>;
    const serverElErrors = serverEl.server.error as Record<string, string>;

    it('every EVENT_MESSAGE_CODE has a non-empty template in both server/en and server/el', () => {
      const codeNames = Object.keys(EVENT_MESSAGE_CODES);
      expect(codeNames.length).toBe(108); // 108 since row 416 (spec 0112: the harsh weather supplement's two)

      for (const code of codeNames) {
        expect(serverEnEvents[code]).toBeDefined();
        expect(serverEnEvents[code].trim().length).toBeGreaterThan(0);

        expect(serverElEvents[code]).toBeDefined();
        expect(serverElEvents[code].trim().length).toBeGreaterThan(0);
      }
    });

    it('ADD_ON_JOINED event code has expected parameters and matching templates in server/en and server/el (row 146)', () => {
      expect((EVENT_MESSAGE_CODES as any).ADD_ON_JOINED).toEqual([
        'courierId',
        'addOnId',
      ]);
      expect(serverEnEvents.ADD_ON_JOINED).toBe(
        'Delivery {{addOnId}} was added to this job as one more order on the way; courier {{courierId}} has taken both',
      );
      expect(serverElEvents.ADD_ON_JOINED).toBe(
        'Η παραγγελία {{addOnId}} προστέθηκε σε αυτή τη δουλειά ως μία ακόμα παραγγελία στον δρόμο· ο διανομέας {{courierId}} έχει αναλάβει και τις δύο',
      );
    });

    it('every EVENT_PART_CODE has a non-empty template in both server/en and server/el', () => {
      const partNames = Object.keys(EVENT_PART_CODES);
      expect(partNames.length).toBe(17); // 17 since row 369 (SKIPPED_FOR_GOOD)

      for (const part of partNames) {
        expect(serverEnParts[part]).toBeDefined();
        expect(serverEnParts[part].trim().length).toBeGreaterThan(0);

        expect(serverElParts[part]).toBeDefined();
        expect(serverElParts[part].trim().length).toBeGreaterThan(0);
      }
    });

    it('every error code exists with non-empty text in both server/en and server/el', () => {
      const enErrorKeys = Object.keys(serverEnErrors);
      const elErrorKeys = Object.keys(serverElErrors);

      expect(enErrorKeys.sort()).toEqual(elErrorKeys.sort());
      expect(enErrorKeys.length).toBeGreaterThan(40);

      for (const code of enErrorKeys) {
        expect(serverEnErrors[code].trim().length).toBeGreaterThan(0);
        expect(serverElErrors[code].trim().length).toBeGreaterThan(0);
      }
    });

    // Row 414 (spec 0110): six event codes with their exact parameter lists, every template placeholder
    // matching its code's list, every enum word needed by the templates, and all ten refusal codes.
    describe('spec 0110 (row 414): cancellation correction and partner charge codes', () => {
      const expectedCodes: Record<string, readonly string[]> = {
        CANCELLATION_CORRECTED: ['from', 'to', 'note'],
        CANCELLATION_CORRECTED_CHARGE_ADDED: [
          'from',
          'to',
          'amount',
          'currency',
          'chargeId',
          'note',
        ],
        CANCELLATION_CORRECTED_CHARGE_WAIVED: [
          'from',
          'to',
          'amount',
          'currency',
          'chargeId',
          'note',
        ],
        CANCELLATION_CORRECTED_CHARGE_PUT_BACK: [
          'from',
          'to',
          'amount',
          'currency',
          'chargeId',
          'note',
        ],
        PARTNER_CHARGE_WAIVED: [
          'chargeReason',
          'amount',
          'currency',
          'chargeId',
          'note',
        ],
        PARTNER_CHARGE_PUT_BACK: [
          'chargeReason',
          'amount',
          'currency',
          'chargeId',
          'note',
        ],
      };

      const refusalCodes = [
        'CORRECTION_NOT_CANCELLED',
        'CORRECTION_OF_REMOVAL',
        'CORRECTION_CHANGED',
        'CORRECTION_TOO_LATE',
        'CHARGE_ON_BILL',
        'CHARGE_ALREADY_WAIVED',
        'CHARGE_NOT_WAIVED',
        'CHARGE_PUT_BACK_TOO_LATE',
        'CHARGE_FOLLOWS_CANCELLATION',
        'CHARGES_WAIVED',
      ] as const;

      it('pins the six new event message codes and their exact parameter lists from spec 0110', () => {
        for (const [code, expectedParams] of Object.entries(expectedCodes)) {
          expect(
            (EVENT_MESSAGE_CODES as Record<string, readonly string[]>)[code],
          ).toEqual(expectedParams);
        }
      });

      it('every placeholder named in the English and Greek templates exists in that code parameter list', () => {
        for (const code of Object.keys(expectedCodes)) {
          const params = (
            EVENT_MESSAGE_CODES as Record<string, readonly string[]>
          )[code];
          const enTemplate = serverEnEvents[code];
          const elTemplate = serverElEvents[code];
          expect(params).toBeDefined();
          expect(enTemplate).toBeDefined();
          expect(elTemplate).toBeDefined();

          for (const placeholder of extractPlaceholders(enTemplate)) {
            expect(params).toContain(placeholder);
          }
          for (const placeholder of extractPlaceholders(elTemplate)) {
            expect(params).toContain(placeholder);
          }
        }
      });

      it('defines cancelledBy.UNKNOWN and all four partnerChargeReason enum words in both languages', () => {
        const enCancelledBy = serverEn.server.enum.cancelledBy as Record<
          string,
          string
        >;
        const elCancelledBy = serverEl.server.enum.cancelledBy as Record<
          string,
          string
        >;
        for (const who of ['RESTAURANT', 'CUSTOMER', 'COOP', 'UNKNOWN']) {
          expect(enCancelledBy[who]?.trim().length).toBeGreaterThan(0);
          expect(elCancelledBy[who]?.trim().length).toBeGreaterThan(0);
        }

        const enReasons = serverEn.server.enum.partnerChargeReason as Record<
          string,
          string
        >;
        const elReasons = serverEl.server.enum.partnerChargeReason as Record<
          string,
          string
        >;
        for (const reason of [
          'CANCELLATION',
          'WAITING',
          'REMOVAL',
          'SPLIT_LEG',
        ]) {
          expect(enReasons[reason]?.trim().length).toBeGreaterThan(0);
          expect(elReasons[reason]?.trim().length).toBeGreaterThan(0);
        }
      });

      it('defines a non-empty English and Greek sentence for every spec 0110 refusal code', () => {
        for (const code of refusalCodes) {
          expect(serverEnErrors[code]).toBeDefined();
          expect(serverEnErrors[code].trim().length).toBeGreaterThan(0);
          expect(serverElErrors[code]).toBeDefined();
          expect(serverElErrors[code].trim().length).toBeGreaterThan(0);
        }
      });
    });

    // Spec 0111 (row 415): coming shifts and date changes — the rider Closed tag and all 8 server error sentences.
    describe('spec 0111 (row 415): coming shifts and date changes', () => {
      const enMap = en as Record<string, string>;
      const elMap = el as Record<string, string>;

      it('defines shift_closed as Closed in English and Κλειστή in Greek', () => {
        expect(enMap.shift_closed).toBe('Closed');
        expect(elMap.shift_closed).toBe('Κλειστή');
      });

      const spec0111Errors: Array<{ code: string; en: string; el: string }> = [
        {
          code: 'SHIFT_CLOSED',
          en: 'This shift is closed on that date.',
          el: 'Η βάρδια είναι κλειστή εκείνη την ημέρα.',
        },
        {
          code: 'SHIFT_DATE_CHANGED',
          en: 'This date just changed. Look again.',
          el: 'Η ημερομηνία μόλις άλλαξε. Δείτε ξανά.',
        },
        {
          code: 'SHIFT_DATE_REOPEN_TOO_LATE',
          en: 'A rider is still booked and was told they can drop until the start, so this date stays closed.',
          el: 'Ένας διανομέας έχει ακόμη κράτηση και ξέρει ότι μπορεί να την αφήσει ως την έναρξη, οπότε η ημέρα μένει κλειστή.',
        },
        {
          code: 'SHIFT_DATE_OUT_OF_RANGE',
          en: 'Pick a date from today to a year ahead.',
          el: 'Διαλέξτε ημερομηνία από σήμερα έως έναν χρόνο μετά.',
        },
        {
          code: 'SHIFT_DATE_CLOSED_WITH_LIMIT',
          en: 'A closed shift takes no rider limit.',
          el: 'Μια κλειστή βάρδια δεν παίρνει όριο διανομέων.',
        },
        {
          code: 'SHIFT_DATE_NOTHING_CHANGED',
          en: 'Close the shift, change its riders or add a note.',
          el: 'Κλείστε τη βάρδια, αλλάξτε τους διανομείς ή γράψτε σημείωση.',
        },
        {
          code: 'SHIFT_DATE_NOTE_TOO_LONG',
          en: 'The note can have up to 100 characters.',
          el: 'Η σημείωση έχει έως 100 χαρακτήρες.',
        },
        {
          code: 'SHIFT_MINIMUM_ABOVE_LIMIT',
          en: "The minimum can't be above the rider limit.",
          el: 'Το ελάχιστο δεν μπορεί να ξεπερνά το όριο διανομέων.',
        },
      ];

      it.each(spec0111Errors)(
        'copies $code word for word in both English and Greek',
        ({ code, en: expectedEn, el: expectedEl }) => {
          expect(serverEnErrors[code]).toBe(expectedEn);
          expect(serverElErrors[code]).toBe(expectedEl);
        },
      );
    });

    // Spec 0112 (row 416): harsh weather supplement — rider keys, event codes, enums, refusals, and notices.
    describe('spec 0112 (row 416): harsh weather supplement sentences (AC-21)', () => {
      const enMap = en as Record<string, string>;
      const elMap = el as Record<string, string>;
      const serverEnNotices = serverEn.server.notice as Record<string, string>;
      const serverElNotices = serverEl.server.notice as Record<string, string>;

      it('pins the mobile harsh weather translation keys word for word in English and Greek', () => {
        // Row 419: "Includes" without a plus sign so nobody adds it on top of the offer pay.
        expect(enMap.offer_harsh_weather).toBe(
          'Includes harsh weather {{amount}}',
        );
        expect(elMap.offer_harsh_weather).toBe(
          'Περιλαμβάνει κακοκαιρία {{amount}}',
        );
        expect(enMap.offer_harsh_weather).not.toContain('+');
        expect(elMap.offer_harsh_weather).not.toContain('+');

        expect(enMap.earnings_harsh_weather).toBe('Harsh weather');
        expect(elMap.earnings_harsh_weather).toBe('Κακοκαιρία');

        expect(enMap.earnings_includes_weather).toBe(
          '{{what}} · includes harsh weather',
        );
        expect(elMap.earnings_includes_weather).toBe(
          '{{what}} · περιλαμβάνει κακοκαιρία',
        );

        // Row 419: cancelled job paid without the offer's harsh weather supplement.
        expect(enMap.earnings_without_weather).toBe(
          '{{what}} · without harsh weather',
        );
        expect(elMap.earnings_without_weather).toBe(
          '{{what}} · χωρίς κακοκαιρία',
        );

        expect(enMap.cancelled_pay_without_weather).toBe(
          '{{pay}} Without harsh weather.',
        );
        expect(elMap.cancelled_pay_without_weather).toBe(
          '{{pay}} Χωρίς προσαύξηση κακοκαιρίας.',
        );

        expect(enMap.how_weather_periods).toBe('Harsh weather periods');
        expect(elMap.how_weather_periods).toBe('Περίοδοι κακοκαιρίας');

        expect(enMap.how_weather_reach).toBe('Last 2 months');
        expect(elMap.how_weather_reach).toBe('Τελευταίοι 2 μήνες');

        expect(enMap.how_weather_on_now).toBe('{{start}}, on now');
        expect(elMap.how_weather_on_now).toBe('{{start}}, ισχύει τώρα');
      });

      it('pins the two WEATHER_SUPPLEMENT_ADDED event codes, their params, and templates in both languages', () => {
        expect(EVENT_MESSAGE_CODES.WEATHER_SUPPLEMENT_ADDED).toEqual([
          'percent',
          'amount',
          'currency',
          'weather',
        ]);
        expect(EVENT_MESSAGE_CODES.WEATHER_SUPPLEMENT_ADDED_OTHER).toEqual([
          'percent',
          'amount',
          'currency',
        ]);

        expect(serverEnEvents.WEATHER_SUPPLEMENT_ADDED).toBe(
          'Harsh weather supplement: {{percent}}%, {{amount, money}} ($t(server.enum.harshWeather.{{weather}}))',
        );
        expect(serverElEvents.WEATHER_SUPPLEMENT_ADDED).toBe(
          'Προσαύξηση κακοκαιρίας: {{percent}}%, {{amount, money}} ($t(server.enum.harshWeather.{{weather}}))',
        );
        expect(serverEnEvents.WEATHER_SUPPLEMENT_ADDED_OTHER).toBe(
          'Harsh weather supplement: {{percent}}%, {{amount, money}}',
        );
        expect(serverElEvents.WEATHER_SUPPLEMENT_ADDED_OTHER).toBe(
          'Προσαύξηση κακοκαιρίας: {{percent}}%, {{amount, money}}',
        );
      });

      it('pins all five harshWeather enum words in both languages', () => {
        expect(serverEn.server.enum.harshWeather).toEqual({
          RAIN: 'rain',
          WIND: 'wind',
          COLD_SNOW: 'cold or snow',
          HEAT: 'heat',
          OTHER: 'other',
        });
        expect(serverEl.server.enum.harshWeather).toEqual({
          RAIN: 'βροχή',
          WIND: 'άνεμος',
          COLD_SNOW: 'κρύο ή χιόνι',
          HEAT: 'ζέστη',
          OTHER: 'άλλο',
        });
      });

      const spec0112Errors: Array<{ code: string; en: string; el: string }> = [
        {
          code: 'WEATHER_SUPPLEMENT_PERCENT_NOT_SET',
          en: 'Set the harsh weather percentage first.',
          el: 'Ορίστε πρώτα το ποσοστό κακοκαιρίας.',
        },
        {
          code: 'WEATHER_SUPPLEMENT_ALREADY_ON',
          en: 'The harsh weather supplement is already on.',
          el: 'Η προσαύξηση κακοκαιρίας ισχύει ήδη.',
        },
        {
          code: 'WEATHER_SUPPLEMENT_ALREADY_OFF',
          en: 'The harsh weather supplement is already off.',
          el: 'Η προσαύξηση κακοκαιρίας έχει ήδη σταματήσει.',
        },
        {
          code: 'WEATHER_SUPPLEMENT_END_PAST',
          en: 'Pick an end time in the future.',
          el: 'Διαλέξτε ώρα λήξης στο μέλλον.',
        },
        {
          code: 'WEATHER_SUPPLEMENT_NO_SUCH_TIME',
          en: "This time doesn't exist. Pick another.",
          el: 'Αυτή η ώρα δεν υπάρχει. Διαλέξτε άλλη.',
        },
        {
          code: 'WEATHER_SUPPLEMENT_NOT_FOUND',
          en: 'This harsh weather period was not found.',
          el: 'Αυτή η περίοδος κακοκαιρίας δεν βρέθηκε.',
        },
      ];

      it.each(spec0112Errors)(
        'copies refusal $code word for word in both English and Greek',
        ({ code, en: expectedEn, el: expectedEl }) => {
          expect(serverEnErrors[code]).toBe(expectedEn);
          expect(serverElErrors[code]).toBe(expectedEl);
        },
      );

      const spec0112Notices: Array<{ code: string; en: string; el: string }> = [
        {
          code: 'WEATHER_SUPPLEMENT_RIDER',
          en: 'Harsh weather: +{{percent}}% on new orders, until {{endsAt, when}}',
          el: 'Κακοκαιρία: +{{percent}}% στις νέες παραγγελίες, έως {{endsAt, when}}',
        },
        {
          code: 'WEATHER_SUPPLEMENT_RIDER_OPEN',
          en: 'Harsh weather: +{{percent}}% on new orders',
          el: 'Κακοκαιρία: +{{percent}}% στις νέες παραγγελίες',
        },
        {
          code: 'WEATHER_SUPPLEMENT_RESTAURANT',
          en: 'Harsh weather supplement is on ($t(server.enum.harshWeather.{{weather}})), until {{endsAt, when}}.',
          el: 'Ισχύει προσαύξηση κακοκαιρίας ($t(server.enum.harshWeather.{{weather}})), έως {{endsAt, when}}.',
        },
        {
          code: 'WEATHER_SUPPLEMENT_RESTAURANT_OPEN',
          en: 'Harsh weather supplement is on ($t(server.enum.harshWeather.{{weather}})).',
          el: 'Ισχύει προσαύξηση κακοκαιρίας ($t(server.enum.harshWeather.{{weather}})).',
        },
        {
          code: 'WEATHER_SUPPLEMENT_RESTAURANT_OTHER',
          en: 'Harsh weather supplement is on, until {{endsAt, when}}.',
          el: 'Ισχύει προσαύξηση κακοκαιρίας, έως {{endsAt, when}}.',
        },
        {
          code: 'WEATHER_SUPPLEMENT_RESTAURANT_OTHER_OPEN',
          en: 'Harsh weather supplement is on.',
          el: 'Ισχύει προσαύξηση κακοκαιρίας.',
        },
      ];

      it.each(spec0112Notices)(
        'copies notice $code word for word in both English and Greek',
        ({ code, en: expectedEn, el: expectedEl }) => {
          expect(serverEnNotices[code]).toBe(expectedEn);
          expect(serverElNotices[code]).toBe(expectedEl);
        },
      );
    });
  });

  describe('row 146 ADD_ON_JOINED event and backend parity', () => {
    const serverEnEvents = serverEn.server.event as Record<string, string>;
    const serverElEvents = serverEl.server.event as Record<string, string>;

    it('both languages define earnings_event_ADD_ON_JOINED label for rider Earnings timeline (row 146)', () => {
      expect((en as any).earnings_event_ADD_ON_JOINED).toBe(
        'Another order added',
      );
      expect((el as any).earnings_event_ADD_ON_JOINED).toBe(
        'Προστέθηκε παραγγελία',
      );
    });

    it('spec 0058 (row 186, AC-10): defines OFFER_WITHDRAWN timeline label and server sentences in English and Greek', () => {
      const serverEnErrors = serverEn.server.error as Record<string, string>;
      const serverElErrors = serverEl.server.error as Record<string, string>;

      // Job record timeline labels
      expect(
        (en as Record<string, string>).earnings_event_OFFER_WITHDRAWN,
      ).toBe('Offer withdrawn');
      expect(
        (el as Record<string, string>).earnings_event_OFFER_WITHDRAWN,
      ).toBe('Απόσυρση πρότασης');

      // Event message codes and params
      expect(EVENT_MESSAGE_CODES.OFFER_WITHDRAWN_BY_ADMIN).toEqual([
        'admin',
        'courierId',
      ]);
      expect(EVENT_MESSAGE_CODES.OFFER_WITHDRAWN_BY_ADMIN_WITH_REASON).toEqual([
        'admin',
        'courierId',
        'note',
      ]);

      // Copied server event sentences
      expect(serverEnEvents.OFFER_WITHDRAWN_BY_ADMIN).toBe(
        'Admin {{admin}} withdrew the offer to courier {{courierId}}',
      );
      expect(serverElEvents.OFFER_WITHDRAWN_BY_ADMIN).toBe(
        'Ο διαχειριστής {{admin}} απέσυρε την πρόταση προς τον διανομέα {{courierId}}',
      );
      expect(serverEnEvents.OFFER_WITHDRAWN_BY_ADMIN_WITH_REASON).toBe(
        'Admin {{admin}} withdrew the offer to courier {{courierId}}: {{note}}',
      );
      expect(serverElEvents.OFFER_WITHDRAWN_BY_ADMIN_WITH_REASON).toBe(
        'Ο διαχειριστής {{admin}} απέσυρε την πρόταση προς τον διανομέα {{courierId}}: {{note}}',
      );

      // Copied server error sentence for 409 OFFER_NOT_OPEN
      expect(serverEnErrors.OFFER_NOT_OPEN).toBe(
        'This offer has already ended or changed.',
      );
      expect(serverElErrors.OFFER_NOT_OPEN).toBe(
        'Αυτή η πρόταση έχει ήδη λήξει ή αλλάξει.',
      );
    });

    it('spec 0081 (row 324): defines the 7 food-outcome server sentences and both rider notice strings in English and Greek', () => {
      const serverEnErrors = serverEn.server.error as Record<string, string>;
      const serverElErrors = serverEl.server.error as Record<string, string>;
      const enMap = en as Record<string, string>;
      const elMap = el as Record<string, string>;

      // Rider notice wording (AC-13, decision 324.8)
      expect(enMap.food_outcome_returned).toBe(
        'Dispatch recorded food returned, #{{code}}',
      );
      expect(enMap.food_outcome_not_returned).toBe(
        'Dispatch recorded food not returned, #{{code}}',
      );
      expect(elMap.food_outcome_returned).toBe(
        'Η διανομή κατέγραψε επιστροφή φαγητού, #{{code}}',
      );
      expect(elMap.food_outcome_not_returned).toBe(
        'Η διανομή κατέγραψε μη επιστροφή φαγητού, #{{code}}',
      );

      // Event message codes and params (AC-2)
      expect(EVENT_MESSAGE_CODES.FOOD_RETURNED_BY_ADMIN).toEqual([
        'admin',
        'note',
      ]);
      expect(EVENT_MESSAGE_CODES.FOOD_NOT_RETURNED_BY_ADMIN).toEqual([
        'admin',
        'note',
      ]);

      // Two copied event sentences (spec 0081 Words table)
      expect(serverEnEvents.FOOD_RETURNED_BY_ADMIN).toBe(
        '{{admin}} marked the food returned: {{note}}',
      );
      expect(serverElEvents.FOOD_RETURNED_BY_ADMIN).toBe(
        '{{admin}} σημείωσε ότι το φαγητό επιστράφηκε: {{note}}',
      );
      expect(serverEnEvents.FOOD_NOT_RETURNED_BY_ADMIN).toBe(
        '{{admin}} marked the food not returned: {{note}}',
      );
      expect(serverElEvents.FOOD_NOT_RETURNED_BY_ADMIN).toBe(
        '{{admin}} σημείωσε ότι το φαγητό δεν επιστράφηκε: {{note}}',
      );

      // Five copied refusal sentences (spec 0081 Words table)
      expect(serverEnErrors.FOOD_TIME_OUT_OF_RANGE).toBe(
        'The time must be from the cancellation to 24 hours after it, and not in the future.',
      );
      expect(serverElErrors.FOOD_TIME_OUT_OF_RANGE).toBe(
        'Η ώρα πρέπει να είναι από την ακύρωση έως 24 ώρες μετά, και όχι στο μέλλον.',
      );
      expect(serverEnErrors.FOOD_NOT_AFTER_PICKUP).toBe(
        'This delivery was not cancelled after pickup.',
      );
      expect(serverElErrors.FOOD_NOT_AFTER_PICKUP).toBe(
        'Η παραγγελία δεν ακυρώθηκε μετά την παραλαβή.',
      );
      expect(serverEnErrors.FOOD_NO_RIDER).toBe('This delivery has no rider.');
      expect(serverElErrors.FOOD_NO_RIDER).toBe(
        'Η παραγγελία δεν έχει διανομέα.',
      );
      expect(serverEnErrors.FOOD_ALREADY_RECORDED).toBe(
        'What happened to the food is already recorded.',
      );
      expect(serverElErrors.FOOD_ALREADY_RECORDED).toBe(
        'Έχει ήδη καταγραφεί τι έγινε το φαγητό.',
      );
      expect(serverEnErrors.FOOD_NOTHING_TO_CORRECT).toBe(
        'Nothing is recorded yet to correct.',
      );
      expect(serverElErrors.FOOD_NOTHING_TO_CORRECT).toBe(
        'Δεν υπάρχει ακόμη καταγραφή για διόρθωση.',
      );
    });

    const backendPaths = getBackendPaths();
    if (backendPaths.shouldSkip) {
      warnBackendAbsentOnce(backendPaths.backendDir, 'server copy checks');
    }

    const itBackendCopy = backendPaths.shouldSkip ? it.skip : it;

    itBackendCopy(
      'verifies ADD_ON_JOINED params and sentences match opencourier-backend copies when present (row 146)',
      () => {
        const backendEnContent = fs.readFileSync(
          backendPaths.backendEnPath,
          'utf-8',
        );
        const backendElContent = fs.readFileSync(
          backendPaths.backendElPath,
          'utf-8',
        );
        const backendMessagesContent = fs.readFileSync(
          backendPaths.backendMessagesPath,
          'utf-8',
        );

        // Extract backend message code params: ADD_ON_JOINED: ['courierId', 'addOnId'],
        const backendCodeMatch = backendMessagesContent.match(
          /ADD_ON_JOINED:\s*\[([^\]]+)\]/,
        );
        expect(backendCodeMatch).not.toBeNull();
        const backendParams = (backendCodeMatch?.[1] ?? '')
          .split(',')
          .map(s => s.trim().replace(/['"]/g, ''));
        expect((EVENT_MESSAGE_CODES as any).ADD_ON_JOINED).toEqual(
          backendParams,
        );

        // Extract backend sentences
        const backendEnSentenceMatch = backendEnContent.match(
          /ADD_ON_JOINED:\s*'([^']+)'/,
        );
        expect(backendEnSentenceMatch).not.toBeNull();
        expect(serverEnEvents.ADD_ON_JOINED).toBe(
          backendEnSentenceMatch?.[1] ?? '',
        );

        const backendElSentenceMatch = backendElContent.match(
          /ADD_ON_JOINED:\s*\n?\s*'([^']+)'/,
        );
        expect(backendElSentenceMatch).not.toBeNull();
        expect(serverElEvents.ADD_ON_JOINED).toBe(
          backendElSentenceMatch?.[1] ?? '',
        );
      },
    );
  });

  // Row 194 (decision 194.1): every split event (plus BOX_SIZE_CHANGED written by a split)
  // has its own short label in both languages so the job record never falls back to "Update".
  describe('row 194 split job record labels', () => {
    const enMap = en as Record<string, string>;
    const elMap = el as Record<string, string>;

    const splitEventLabels: Array<{
      type: string;
      en: string;
      el: string;
    }> = [
      {
        type: 'SPLIT_REQUESTED',
        en: 'Split asked for',
        el: 'Αίτημα διαχωρισμού',
      },
      {
        type: 'SPLIT_CONFIRMED',
        en: 'Order split',
        el: 'Διαχωρισμός',
      },
      {
        type: 'SPLIT_REFUSED',
        en: 'Split refused',
        el: 'Απόρριψη διαχωρισμού',
      },
      {
        type: 'SPLIT_CLOSED',
        en: 'Split request closed',
        el: 'Κλείσιμο αιτήματος διαχωρισμού',
      },
      {
        type: 'PARTNER_CHARGED_FOR_SPLIT',
        en: 'Restaurant charged',
        el: 'Χρέωση καταστήματος',
      },
      {
        type: 'PARTNER_SPLIT_CHARGE_VOIDED',
        en: 'Restaurant charge cancelled',
        el: 'Ακύρωση χρέωσης',
      },
      {
        type: 'BOX_SIZE_CHANGED',
        en: 'Size changed',
        el: 'Αλλαγή μεγέθους',
      },
    ];

    it.each(splitEventLabels)(
      'defines a non-empty English and Greek label for $type distinct from the Update fallback',
      ({ type, en: expectedEn, el: expectedEl }) => {
        const key = `earnings_event_${type}`;

        expect(enMap[key]).toBeDefined();
        expect(enMap[key].trim().length).toBeGreaterThan(0);
        expect(enMap[key]).not.toBe(enMap.earnings_event_update);
        expect(enMap[key]).toBe(expectedEn);

        expect(elMap[key]).toBeDefined();
        expect(elMap[key].trim().length).toBeGreaterThan(0);
        expect(elMap[key]).not.toBe(elMap.earnings_event_update);
        expect(elMap[key]).toBe(expectedEl);
      },
    );
  });
});

describe('Backend path resolution and skip guard', () => {
  it('skips when default backend dir is absent and no override is set', () => {
    const paths = getBackendPaths({
      defaultDir: path.resolve(
        __dirname,
        '../../../nonexistent-backend-for-test',
      ),
      env: {},
    });
    expect(paths.shouldSkip).toBe(true);
    expect(paths.dirExists).toBe(false);
  });

  it('turns skip into failure when REQUIRE_BACKEND=1 even if backend dir is absent', () => {
    const paths = getBackendPaths({
      defaultDir: path.resolve(
        __dirname,
        '../../../nonexistent-backend-for-test',
      ),
      env: { REQUIRE_BACKEND: '1' },
    });
    expect(paths.shouldSkip).toBe(false);
    expect(paths.requireBackend).toBe(true);
    expect(paths.dirExists).toBe(false);
  });

  it('does not skip when an override path is set, even if the directory does not exist', () => {
    const paths = getBackendPaths({
      env: { OPENCOURIER_BACKEND_DIR: '/nonexistent/override/dir' },
    });
    expect(paths.shouldSkip).toBe(false);
    expect(paths.hasOverride).toBe(true);
    expect(paths.dirExists).toBe(false);
  });

  it('detects missing required file in present directory', () => {
    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), 'oc-scratch-backend-'),
    );
    try {
      const paths = getBackendPaths({
        env: { OPENCOURIER_BACKEND_DIR: tempDir },
      });
      expect(paths.shouldSkip).toBe(false);
      expect(paths.dirExists).toBe(true);
      expect(fs.existsSync(paths.backendEnPath)).toBe(false);
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('does not fail existence check when all three per file overrides exist even if default dir is absent', () => {
    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), 'oc-scratch-overrides-'),
    );
    try {
      const enPath = path.join(tempDir, 'en.ts');
      const elPath = path.join(tempDir, 'el.ts');
      const msgPath = path.join(tempDir, 'event-messages.ts');
      fs.writeFileSync(enPath, 'export const en = {};');
      fs.writeFileSync(elPath, 'export const el = {};');
      fs.writeFileSync(
        msgPath,
        'export const EVENT_MESSAGE_CODES = {}; export const EVENT_PART_CODES = {};',
      );

      const paths = getBackendPaths({
        defaultDir: path.resolve(
          __dirname,
          '../../../nonexistent-backend-for-test',
        ),
        env: {
          BACKEND_EN_PATH: enPath,
          BACKEND_EL_PATH: elPath,
          BACKEND_MESSAGES_PATH: msgPath,
        },
      });
      expect(paths.shouldSkip).toBe(false);
      expect(paths.allFilesOverridden).toBe(true);
      expect(paths.dirExists).toBe(false);
      expect(fs.existsSync(paths.backendEnPath)).toBe(true);
      expect(fs.existsSync(paths.backendElPath)).toBe(true);
      expect(fs.existsSync(paths.backendMessagesPath)).toBe(true);

      expect(() => assertBackendFilesExist(paths)).not.toThrow();
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });
});

describe('Row 163: Every copied server sentence is checked against the backend', () => {
  const backendPaths = getBackendPaths();

  if (backendPaths.shouldSkip) {
    warnBackendAbsentOnce(backendPaths.backendDir, 'server copy checks');
  }

  const itRow163 = backendPaths.shouldSkip ? it.skip : it;

  itRow163('ensures backend directory and localization files exist', () => {
    assertBackendFilesExist(backendPaths);
  });

  it('fails with a clear message naming the file if an evaluated file calls require', () => {
    const tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), 'oc-scratch-require-'),
    );
    const scratchRequireFile = path.join(tempDir, 'scratch-require.ts');
    fs.writeFileSync(
      scratchRequireFile,
      'const crypto = require("crypto"); export const data = { crypto };',
    );
    try {
      expect(() => loadTypeScriptFile(scratchRequireFile)).toThrow(
        /attempted to call require\('crypto'\)/,
      );
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  let cachedBackendEn: { en: { server: Record<string, unknown> } } | null =
    null;
  let cachedBackendEl: { el: { server: Record<string, unknown> } } | null =
    null;
  let cachedBackendMessages: {
    EVENT_MESSAGE_CODES: Record<string, readonly string[]>;
    EVENT_PART_CODES: Record<string, readonly string[]>;
  } | null = null;

  function getBackendEn() {
    if (!cachedBackendEn) {
      if (!fs.existsSync(backendPaths.backendEnPath)) {
        throw new Error(
          `Backend localization file missing: en.ts (checked ${backendPaths.backendEnPath})`,
        );
      }
      cachedBackendEn = loadTypeScriptFile<{
        en: { server: Record<string, unknown> };
      }>(backendPaths.backendEnPath);
    }
    return cachedBackendEn;
  }

  function getBackendEl() {
    if (!cachedBackendEl) {
      if (!fs.existsSync(backendPaths.backendElPath)) {
        throw new Error(
          `Backend localization file missing: el.ts (checked ${backendPaths.backendElPath})`,
        );
      }
      cachedBackendEl = loadTypeScriptFile<{
        el: { server: Record<string, unknown> };
      }>(backendPaths.backendElPath);
    }
    return cachedBackendEl;
  }

  function getBackendMessages() {
    if (!cachedBackendMessages) {
      if (!fs.existsSync(backendPaths.backendMessagesPath)) {
        throw new Error(
          `Backend localization file missing: event-messages.ts (checked ${backendPaths.backendMessagesPath})`,
        );
      }
      cachedBackendMessages = loadTypeScriptFile<{
        EVENT_MESSAGE_CODES: Record<string, readonly string[]>;
        EVENT_PART_CODES: Record<string, readonly string[]>;
      }>(backendPaths.backendMessagesPath);
    }
    return cachedBackendMessages;
  }

  itRow163(
    'ensures backend and app define the exact same set of server groups',
    () => {
      const backendEnModule = getBackendEn();
      const backendElModule = getBackendEl();

      const expectedEnGroups = Object.keys(backendEnModule.en.server).sort();
      const expectedElGroups = Object.keys(backendElModule.el.server).sort();

      expect(Object.keys(serverEn.server).sort()).toEqual(expectedEnGroups);
      expect(Object.keys(serverEl.server).sort()).toEqual(expectedElGroups);
    },
  );

  itRow163(
    'compares every copied English server sentence with the backend word for word',
    () => {
      const backendEnModule = getBackendEn();
      const backendLeaves = leaves(backendEnModule.en.server);
      const appLeaves = leaves(serverEn.server);

      const { missingInApp, extraInApp, mismatches } = compareLeaves(
        backendLeaves,
        appLeaves,
      );

      expect(missingInApp).toEqual([]);
      expect(extraInApp).toEqual([]);
      expect(mismatches).toEqual([]);
    },
  );

  itRow163(
    'compares every copied Greek server sentence with the backend word for word',
    () => {
      const backendElModule = getBackendEl();
      const backendLeaves = leaves(backendElModule.el.server);
      const appLeaves = leaves(serverEl.server);

      const { missingInApp, extraInApp, mismatches } = compareLeaves(
        backendLeaves,
        appLeaves,
      );

      expect(missingInApp).toEqual([]);
      expect(extraInApp).toEqual([]);
      expect(mismatches).toEqual([]);
    },
  );

  // Check each server group individually so test failure output pinpoints the exact group
  // 'as const' tells TypeScript the array items are literal string values, not generic strings
  const copiedGroups = [
    'event',
    'eventPart',
    'enum',
    'error',
    'notice',
    'board',
    'mail',
  ] as const;

  for (const group of copiedGroups) {
    itRow163(
      `matches English server.${group} sentences word for word with backend`,
      () => {
        const backendEnModule = getBackendEn();
        const backendGroup = backendEnModule.en.server[group];
        const appGroup = (serverEn.server as Record<string, unknown>)[group];

        const backendLeaves = leaves(backendGroup);
        const appLeaves = leaves(appGroup || {});

        const { missingInApp, extraInApp, mismatches } = compareLeaves(
          backendLeaves,
          appLeaves,
        );

        expect(missingInApp).toEqual([]);
        expect(extraInApp).toEqual([]);
        expect(mismatches).toEqual([]);
        expect(appGroup).toEqual(backendGroup);
      },
    );

    itRow163(
      `matches Greek server.${group} sentences word for word with backend`,
      () => {
        const backendElModule = getBackendEl();
        const backendGroup = backendElModule.el.server[group];
        const appGroup = (serverEl.server as Record<string, unknown>)[group];

        const backendLeaves = leaves(backendGroup);
        const appLeaves = leaves(appGroup || {});

        const { missingInApp, extraInApp, mismatches } = compareLeaves(
          backendLeaves,
          appLeaves,
        );

        expect(missingInApp).toEqual([]);
        expect(extraInApp).toEqual([]);
        expect(mismatches).toEqual([]);
        expect(appGroup).toEqual(backendGroup);
      },
    );
  }

  itRow163(
    'ensures EVENT_MESSAGE_CODES and EVENT_PART_CODES match the backend exactly',
    () => {
      const backendMsgModule = getBackendMessages();

      // EVENT_MESSAGE_CODES comparison
      const backendMsgCodes = Object.keys(
        backendMsgModule.EVENT_MESSAGE_CODES,
      ).sort();
      const appMsgCodes = Object.keys(EVENT_MESSAGE_CODES).sort();

      const missingMsgCodes = backendMsgCodes.filter(
        c => !(c in EVENT_MESSAGE_CODES),
      );
      const extraMsgCodes = appMsgCodes.filter(
        c => !(c in backendMsgModule.EVENT_MESSAGE_CODES),
      );

      expect(missingMsgCodes).toEqual([]);
      expect(extraMsgCodes).toEqual([]);
      expect(EVENT_MESSAGE_CODES).toEqual(backendMsgModule.EVENT_MESSAGE_CODES);

      // EVENT_PART_CODES comparison
      const backendPartCodes = Object.keys(
        backendMsgModule.EVENT_PART_CODES,
      ).sort();
      const appPartCodes = Object.keys(EVENT_PART_CODES).sort();

      const missingPartCodes = backendPartCodes.filter(
        c => !(c in EVENT_PART_CODES),
      );
      const extraPartCodes = appPartCodes.filter(
        c => !(c in backendMsgModule.EVENT_PART_CODES),
      );

      expect(missingPartCodes).toEqual([]);
      expect(extraPartCodes).toEqual([]);
      expect(EVENT_PART_CODES).toEqual(backendMsgModule.EVENT_PART_CODES);
    },
  );
});

// Row 263: the refusal for a stop's written reason that is too long is copied from the backend word for word, in
// both languages (an admin only sentence; the copy keeps the app's server words equal to the backend's file).
describe('Row 263: DISPATCH_STOP_REASON_TEXT_LENGTH is copied word for word', () => {
  const ENGLISH = 'Write the reason in 140 characters or fewer.';
  const GREEK = 'Γράψτε την αιτία με έως 140 χαρακτήρες.';

  it('the app has the sentence in English and Greek', () => {
    expect(
      (serverEn.server.error as Record<string, string>)
        .DISPATCH_STOP_REASON_TEXT_LENGTH,
    ).toBe(ENGLISH);
    expect(
      (serverEl.server.error as Record<string, string>)
        .DISPATCH_STOP_REASON_TEXT_LENGTH,
    ).toBe(GREEK);
  });

  const backendPaths = getBackendPaths();
  if (backendPaths.shouldSkip) {
    warnBackendAbsentOnce(backendPaths.backendDir, 'row 263 copy check');
  }
  const itBackend = backendPaths.shouldSkip ? it.skip : it;

  itBackend("equals the backend's English and Greek sentence", () => {
    const backendEn = loadTypeScriptFile<{
      en: { server: { error: Record<string, string> } };
    }>(backendPaths.backendEnPath);
    const backendEl = loadTypeScriptFile<{
      el: { server: { error: Record<string, string> } };
    }>(backendPaths.backendElPath);

    expect(backendEn.en.server.error.DISPATCH_STOP_REASON_TEXT_LENGTH).toBe(
      ENGLISH,
    );
    expect(backendEl.el.server.error.DISPATCH_STOP_REASON_TEXT_LENGTH).toBe(
      GREEK,
    );
    expect(
      (serverEn.server.error as Record<string, string>)
        .DISPATCH_STOP_REASON_TEXT_LENGTH,
    ).toBe(backendEn.en.server.error.DISPATCH_STOP_REASON_TEXT_LENGTH);
    expect(
      (serverEl.server.error as Record<string, string>)
        .DISPATCH_STOP_REASON_TEXT_LENGTH,
    ).toBe(backendEl.el.server.error.DISPATCH_STOP_REASON_TEXT_LENGTH);
  });
});
