import fs from 'fs';
import path from 'path';

// Spec 0052 (AC-8, Value 5): Complaints are never counted, scored, or ranked per rider.
// Nothing turns complaints into a count or metric anywhere in the app.
describe('Value 5 complaint guard (spec 0052, AC-8)', () => {
  const srcDir = path.resolve(__dirname, '..');

  function getSourceFiles(dir: string): string[] {
    const files: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== '__mocks__') {
          files.push(...getSourceFiles(fullPath));
        }
      } else if (
        /\.(ts|tsx)$/.test(entry.name) &&
        !/\.test\.(ts|tsx)$/.test(entry.name)
      ) {
        files.push(fullPath);
      }
    }
    return files;
  }

  it('no source file introduces complaintCount, complaintsCount, complaintScore, or complaintRank', () => {
    const files = getSourceFiles(srcDir);
    const forbiddenPatterns = [
      /\bcomplaintCount\b/i,
      /\bcomplaintsCount\b/i,
      /\bcomplaintScore\b/i,
      /\bcomplaintRating\b/i,
      /\bcomplaintRank\b/i,
    ];

    const violations: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      const lines = content.split('\n');
      lines.forEach((line, index) => {
        for (const pattern of forbiddenPatterns) {
          if (pattern.test(line)) {
            const rel = path.relative(srcDir, file);
            violations.push(`src/${rel}:${index + 1}: ${line.trim()}`);
          }
        }
      });
    }

    expect(violations).toEqual([]);
  });

  // `readFileSync` throws on a missing file, so the guard fails if More or the bar moves.
  it('More does not attach an unread dot or badge to Complaints', () => {
    const more = fs.readFileSync(
      path.join(srcDir, 'screens/More/More.tsx'),
      'utf-8',
    );
    // Each row is one self closing <SettingRow ... />.
    const rows = more.match(/<SettingRow\b[\s\S]*?\/>/g) ?? [];
    const complaints = rows.filter(row => /translations:complaints'/.test(row));

    expect(complaints).toHaveLength(1);
    expect(complaints[0]).not.toMatch(/unread|dot|badge|count|line=/i);
    // Chat's row is the only one that may carry the dot.
    expect(rows.filter(row => /\bunread=/.test(row))).toEqual([
      expect.stringContaining("translations:chat'"),
    ]);
  });

  it('the tab bar draws no badge or count from complaints', () => {
    const bar = fs.readFileSync(
      path.join(srcDir, 'components/TabBar/TabBar.tsx'),
      'utf-8',
    );
    const tabs = fs.readFileSync(
      path.join(srcDir, 'navigation/tabs/TabNavigation.tsx'),
      'utf-8',
    );
    expect(bar).not.toMatch(/complaint|badge/i);
    expect(tabs).not.toMatch(/complaint|badge/i);
  });

  it('ComplaintPage type in types.ts carries no total or totalItems (AC-8, row 83 review)', () => {
    const typesFile = path.join(srcDir, 'types/types.ts');
    const content = fs.readFileSync(typesFile, 'utf-8');
    const complaintPageBlock =
      content.match(/export type ComplaintPage = \{[\s\S]*?\};/)?.[0] ?? '';

    expect(complaintPageBlock).toBeTruthy();
    expect(complaintPageBlock).not.toMatch(/total/i);
  });

  // Row 267 (spec 0075, AC-8, value 5): a decision's finding is shown to the rider on that one complaint
  // and never counted, tallied or scored anywhere in the app.
  it('no source file counts, tallies or scores findings (row 267)', () => {
    const forbidden = [
      /\bfindings?(Count|Counts|Total|Tally|Score|Rate|Rank)\b/i,
      /\b(upheld|noFault|unclear)(Count|Counts|Total|Tally|Score|Rate|Rank)\b/i,
      /\b(count|tally|score|rank)(Findings?|Upheld|NoFault|Unclear)\b/i,
      /finding\b[^\n]*\.length\b/,
    ];
    const violations: string[] = [];
    for (const file of getSourceFiles(srcDir)) {
      const lines = fs.readFileSync(file, 'utf-8').split('\n');
      lines.forEach((line, index) => {
        if (forbidden.some(pattern => pattern.test(line))) {
          violations.push(
            `src/${path.relative(srcDir, file)}:${index + 1}: ${line.trim()}`,
          );
        }
      });
    }
    expect(violations).toEqual([]);
  });

  it("only the complaint's page and its words read a complaint's finding (row 267, spec 0092)", () => {
    // The finding is worded on the page of the complaint it belongs to, nowhere else: not in the list, and no
    // other screen, hook, push handler or service reads it.
    const reads = /\.finding\b|\{[^{}]*\bfinding\b[^{}]*\}\s*=\s*complaint\b/;
    const readers = getSourceFiles(srcDir)
      .filter(file => reads.test(fs.readFileSync(file, 'utf-8')))
      .map(file => path.relative(srcDir, file))
      .sort();
    expect(readers).toEqual([
      path.join('screens', 'ComplaintPage', 'ComplaintPage.tsx'),
      path.join('utilities', 'complaints.ts'),
    ]);
  });
});
