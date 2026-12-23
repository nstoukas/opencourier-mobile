import fs from 'fs';
import path from 'path';
import en from '@app/localization/en/translations';
import el from '@app/localization/el/translations';

// Spec 0091 (AC-14, AC-16, AC-18): what the forms must no longer use, and what had to go.
const root = path.resolve(__dirname, '../..');
const read = (file: string) =>
  fs.readFileSync(path.join(root, file), 'utf-8').replace(/^\s*\/\/.*$/gm, '');

const FILES = [
  'src/screens/ReportIssue/ReportIssue.tsx',
  'src/screens/ReportProduct/ReportProduct.tsx',
  'src/screens/RequestRemoval/RequestRemoval.tsx',
  'src/screens/RequestSplit/RequestSplit.tsx',
  'src/screens/RequestReview/RequestReview.tsx',
  'src/screens/FileComplaint/FileComplaint.tsx',
  'src/screens/AddNote/AddNote.tsx',
  'src/components/ChoiceGroup/ChoiceGroup.tsx',
  'src/components/ChoiceButtons/ChoiceButtons.tsx',
  'src/components/OrderLine/OrderLine.tsx',
  'src/components/SentPage/SentPage.tsx',
  'src/components/FormFailure/FormFailure.tsx',
  'src/components/CallDispatch/CallDispatch.tsx',
  'src/hooks/useFormOutcome.ts',
  'src/hooks/useSendReport.ts',
];

describe('the forms in the new design (spec 0091)', () => {
  it.each(FILES)(
    '%s has no pop up, old colours, gradient or old back button',
    file => {
      const code = read(file);

      expect(code).not.toMatch(/Alert\.alert/);
      expect(code).not.toMatch(/\bColors\b/);
      expect(code).not.toMatch(/gradient/i);
      expect(code).not.toMatch(/BackNavButton/);
      // A colour is a token's name, never a value.
      expect(code).not.toMatch(/['"]#[0-9a-f]{3,8}['"]/i);
    },
  );

  it.each([
    'src/screens/DeleteNote',
    'src/screens/DatePicker',
    'src/screens/RequestRemoval/RequestRemoval.styles.ts',
  ])('%s is gone', gone => {
    expect(fs.existsSync(path.join(root, gone))).toBe(false);
  });

  it('the date picker package, its mock, and the two routes are gone', () => {
    for (const file of ['package.json', 'jest.setup.js', 'licenses.json']) {
      expect(read(file)).not.toContain('react-native-date-picker');
    }
    for (const file of [
      'src/navigation/router.tsx',
      'src/navigation/types.ts',
      'src/navigation/modalCallbacks.ts',
    ]) {
      expect(read(file)).not.toMatch(/DeleteNote|DatePicker|NoteDeleted/);
    }
  });

  it('the words only the old screens used are gone', () => {
    for (const words of [en, el]) {
      for (const key of [
        'delete_prompt',
        'action_undone',
        'report_note_placeholder',
        'address_note_placeholder',
        'removal_note_optional',
        'removal_note_required',
        'split_intro',
        'split_box_count',
        'review_intro_delivery',
        'review_intro_general',
        'review_note_placeholder',
        'complaint_intro',
        'complaint_text_placeholder',
        'complaint_change_photo',
      ]) {
        expect(words).not.toHaveProperty(key);
      }
    }
  });

  it('the address note is an ordinary page, not a card over the job', () => {
    const router = read('src/navigation/router.tsx');
    const screen = router.match(
      /name=\{RootScreen\.AddNoteModal\}[\s\S]*?\/>/,
    )![0];

    expect(screen).toContain('options={DEFAULT_OPTIONS}');
    expect(router).toContain('const DEFAULT_OPTIONS = { headerShown: false };');
  });
});
