import fs from 'fs';
import path from 'path';

// Spec 0092 (AC-18): these screens and their parts are built from the new design's pieces only.
const src = path.resolve(__dirname, '..');
const files = [
  'screens/Shifts/Shifts.tsx',
  'screens/Chat/Chat.tsx',
  'screens/Complaints/Complaints.tsx',
  'screens/ComplaintPage/ComplaintPage.tsx',
  'components/ShiftDays/ShiftDays.tsx',
  'components/MyShift/MyShift.tsx',
  'components/DayShift/DayShift.tsx',
  'components/ChatRow/ChatRow.tsx',
  'components/ChatComposer/ChatComposer.tsx',
  'components/ComplaintRow/ComplaintRow.tsx',
];

describe('the screens of spec 0092 (AC-18)', () => {
  it.each(files)('%s uses none of the old pieces', file => {
    const code = fs.readFileSync(path.join(src, file), 'utf-8');
    expect(code).not.toMatch(/Alert\.alert|\bColors\b|Gradient|BackNavButton/);
  });
});
