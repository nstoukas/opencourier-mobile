import fs from 'fs';
import path from 'path';
import en from './en/translations';
import el from './el/translations';

// Spec 0070 (AC-1, AC-2, AC-3): the taken away card uses its own keys in both languages,
// separate from the cancelled card (whose null pay means something else).
describe('taken_away_* translations in English and Greek (spec 0070)', () => {
  const expectedEnglish: Record<string, string> = {
    taken_away_reassigned: 'Given to another rider',
    taken_away_stop: 'Dispatch stopped',
    taken_away_pay: 'Pay: {{amount}}',
    taken_away_pay_ask: 'Pay: ask dispatch',
    taken_away_keep_food: 'Keep the food. Call dispatch.',
  };

  const expectedGreek: Record<string, string> = {
    taken_away_reassigned: 'Δόθηκε σε άλλον διανομέα',
    taken_away_stop: 'Παύση διανομών',
    taken_away_pay: 'Αμοιβή: {{amount}}',
    taken_away_pay_ask: 'Αμοιβή: ρωτήστε τον συντονισμό',
    taken_away_keep_food: 'Κρατήστε το φαγητό. Καλέστε τον συντονισμό.',
  };

  // Shared button keys used by TakenAwayJobCard must exist in both languages too.
  const sharedKeys = [
    'call_dispatch',
    'chat',
    'cancelled_ok',
    'cancelled_later',
  ] as const;

  it('defines every taken_away_* key in English with the spec wording', () => {
    for (const [key, expected] of Object.entries(expectedEnglish)) {
      expect(en).toHaveProperty(key);
      expect((en as Record<string, string>)[key]).toBe(expected);
    }
  });

  it('defines every taken_away_* key in Greek with the spec wording', () => {
    for (const [key, expected] of Object.entries(expectedGreek)) {
      expect(el).toHaveProperty(key);
      expect((el as Record<string, string>)[key]).toBe(expected);
    }
  });

  it('defines the shared button keys in both English and Greek', () => {
    for (const key of sharedKeys) {
      expect(en[key]).toBeTruthy();
      expect(el[key]).toBeTruthy();
    }
  });

  it('every taken_away_* key referenced in source files exists in both English and Greek', () => {
    const srcDir = path.resolve(__dirname, '..');
    const usedKeys = new Set<string>();

    const scan = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          scan(fullPath);
        } else if (
          (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) &&
          !entry.name.endsWith('.test.ts') &&
          !entry.name.endsWith('.test.tsx')
        ) {
          const content = fs.readFileSync(fullPath, 'utf-8');
          const regex = /translations:(taken_away_[a-z0-9_]+)/g;
          let match: RegExpExecArray | null;
          while ((match = regex.exec(content)) !== null) {
            usedKeys.add(match[1]);
          }
        }
      }
    };

    scan(srcDir);

    expect(usedKeys.size).toBeGreaterThanOrEqual(5);
    for (const key of usedKeys) {
      expect((en as Record<string, string>)[key]).toBeTruthy();
      expect((el as Record<string, string>)[key]).toBeTruthy();
    }
  });
});
