import { Platform } from 'react-native';

// What a screen reader hears at a text box: its label, what is typed in it, then the hint or the error.
// Android's TalkBack reads only the label once a box has one, so a rider never heard their own text
// (spec 0093, AC-17); an iPhone adds the text by itself, and would say it twice. Never pass a password.
export const spokenField = (label: string, typed?: string, note?: string) =>
  [label, Platform.OS === 'android' ? typed : undefined, note]
    .filter(Boolean)
    .join(', ');
