import fs from 'fs';
import path from 'path';

// Spec 0089 (AC-21): the screens and parts of this row ask with the app's own box and draw with tokens only.
const srcDir = path.resolve(__dirname, '..');

const FILES = [
  ...[
    'ScreenHeader',
    'SettingRow',
    'ChoiceRow',
    'FoldedPart',
    'FormPage',
    'EmptyPage',
    'StatusBox',
    'TextField',
  ].map(name => `components/${name}/${name}.tsx`),
  ...[
    'Settings',
    'More',
    'Account',
    'HowItWorks',
    'Licences',
    'PrivacyNotice',
  ].map(name => `screens/${name}/${name}.tsx`),
  ...[
    'AccountChanges',
    'ChangePassword',
    'EmergencyContact',
    'Language',
    'Navigation',
    'OfferSound',
    'RingCheck',
  ].map(name => `screens/SettingsStack/${name}/${name}.tsx`),
  'hooks/useReviewRequests.ts',
  'styles/page.ts',
];

// `useSendReviewRequest` keeps its Alert: its form is row 338's. So in that hook only the withdraw part is read.
const sourceOf = (file: string): string => {
  const source = fs.readFileSync(path.join(srcDir, file), 'utf-8');
  return file === 'hooks/useReviewRequests.ts'
    ? source.slice(source.indexOf('export const useWithdrawReviewRequest'))
    : source;
};

describe('screen frame guard (spec 0089, AC-21)', () => {
  it.each(FILES)('%s', file => {
    const source = sourceOf(file);
    expect(source.length).toBeGreaterThan(100);
    expect(source).not.toMatch(/Alert\.alert/);
    expect(source).not.toMatch(/styles\/colors|\bColors\b/);
    expect(source).not.toMatch(/fontSize:\s*\d/);
    // A style file beside it would hide both from this guard.
    expect(source).not.toMatch(/from '\.\/[\w.]*styles'/);
  });
});
