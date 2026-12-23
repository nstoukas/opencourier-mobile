import { Platform } from 'react-native';
import { spokenField } from './spokenField';

// Spec 0093 (AC-17): what a screen reader hears at a text box.
describe('spokenField (spec 0093, AC-17)', () => {
  const originalOS = Platform.OS;
  afterEach(() => {
    Platform.OS = originalOS;
  });

  it('on an iPhone says the label and the note only: it reads the typed text by itself', () => {
    expect(Platform.OS).toBe('ios');
    expect(spokenField('Email', 'a@b.gr', 'Wrong email')).toBe(
      'Email, Wrong email',
    );
    expect(spokenField('Email', 'a@b.gr')).toBe('Email');
  });

  it('on Android says the label, the typed text, then the note', () => {
    Platform.OS = 'android';
    expect(spokenField('Email', 'a@b.gr', 'Wrong email')).toBe(
      'Email, a@b.gr, Wrong email',
    );
    expect(spokenField('Email', 'a@b.gr')).toBe('Email, a@b.gr');
    // Empty parts leave no stray comma.
    expect(spokenField('Email', '', 'Wrong email')).toBe('Email, Wrong email');
    expect(spokenField('Email', '')).toBe('Email');
  });
});
