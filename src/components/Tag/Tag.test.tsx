import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { Tag } from './Tag';

// Spec 0092: a state in a word or two. The words say it.
describe('Tag', () => {
  it.each(['quiet', 'green', 'yellow'] as const)(
    'shows its words in the %s tone',
    tone => {
      render(<Tag tone={tone} text="Booked" />);
      expect(screen.getByText('Booked')).toBeTruthy();
    },
  );

  it('is not a header unless it is the title of what follows', () => {
    const { rerender } = render(<Tag text="Full" />);
    expect(screen.queryByRole('header')).toBeNull();

    rerender(<Tag header text="Withdrawn" />);
    expect(screen.getByRole('header')).toBeTruthy();
  });

  it('gives a Greek capital with an accent room on its left', () => {
    render(<Tag text="Έκλεισε" />);
    expect((screen.toJSON() as any).children[0]).toBe('\u200AΈκλεισε');
  });
});
