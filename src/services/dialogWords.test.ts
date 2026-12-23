import fs from 'fs';
import path from 'path';
import en from '@app/localization/en/translations';
import el from '@app/localization/el/translations';

// Spec 0086 (AC-20, AC-22 and "What goes").
const src = path.join(__dirname, '..');

it.each([
  'hooks/useHandBack.ts',
  'hooks/useLeaveWait.ts',
  'hooks/useSplitRequest.ts',
  'hooks/useRemovalRequest.ts',
  'hooks/useMoveDropoffPin.ts',
  'hooks/useAddressNotes.ts',
  'hooks/useOrder.ts',
  'hooks/useNavigateTo.ts',
  'hooks/useUser.ts',
  'components/MapNotices/MapNotice.tsx',
  'components/JobNotesLine/JobNotesLine.tsx',
  'components/JobBoxes/JobBoxes.tsx',
  'components/JobFooter/JobFooter.tsx',
  'components/JobFooter/useJobActions.ts',
  'components/InProgressCell/InProgressCell.tsx',
  'screens/Home/Home.tsx',
  'services/locationForOnline.ts',
  'services/offerPush/goOnlineChecks.ts',
])('%s asks with no phone pop up and no action sheet (AC-20)', file => {
  // Comments may still name them.
  const code = fs
    .readFileSync(path.join(src, file), 'utf8')
    .replace(/\/\/.*$/gm, '');
  expect(code).not.toMatch(/Alert\.alert|ActionSheet/);
});

it.each([
  ['to_restaurant', 'Προς το κατάστημα', 'To the restaurant'],
  ['job_call', 'Κλήση', 'Call'],
  ['job_message', 'Μήνυμα', 'Message'],
  [
    'im_here_hint',
    'Αν δεν καταγράφηκε μόνο του',
    'If it was not noted by itself',
  ],
  ['waiting_paid_from', 'Με αμοιβή από {{from}}', 'Paid from {{from}}'],
  ['split_box_title', 'Αναμονή για διαχωρισμό', 'Waiting for the split'],
  ['split_leave_from', 'Αποχώρηση από {{at}}', 'Leave from {{at}}'],
  ['pin_reading', 'Εύρεση της θέσης σας…', 'Finding your location…'],
  [
    'distance_and_time_one',
    '{{km}} km · {{minutes}} λεπτό',
    '{{km}} km · {{minutes}} min',
  ],
  [
    'distance_and_time_other',
    '{{km}} km · {{minutes}} λεπτά',
    '{{km}} km · {{minutes}} min',
  ],
])('%s is said in both languages (AC-22)', (key, greek, english) => {
  expect((el as Record<string, unknown>)[key]).toBe(greek);
  expect((en as Record<string, unknown>)[key]).toBe(english);
});

it('the stage strip and its words are gone', () => {
  expect(fs.existsSync(path.join(src, 'components/StageStrip'))).toBe(false);
  for (const words of [en, el]) {
    expect(Object.keys(words)).not.toEqual(
      expect.arrayContaining(['stage_restaurant']),
    );
    expect(Object.keys(words)).not.toContain('stage_customer');
  }
});

// Row 333: the action sheet package is gone. Its name is put together so that this file does not say it.
it('nothing in src, package.json or jest.setup.js names the action sheet package', () => {
  const name = ['react-native', 'action', 'sheet'].join('-');
  const root = path.join(src, '..');
  const under = (folder: string): string[] =>
    fs.readdirSync(folder, { withFileTypes: true }).flatMap(entry => {
      const file = path.join(folder, entry.name);
      return entry.isDirectory() ? under(file) : [file];
    });
  const files = [
    ...under(src),
    path.join(root, 'package.json'),
    path.join(root, 'jest.setup.js'),
  ];
  expect(files.length).toBeGreaterThan(100);
  expect(
    files.filter(file => fs.readFileSync(file, 'utf8').includes(name)),
  ).toEqual([]);
});
