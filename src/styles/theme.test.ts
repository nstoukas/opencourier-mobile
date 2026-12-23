import { color, colors, withAlpha } from './theme';

// Spec 0007 (AC-1): the two helpers the app uses beside the tokens.
describe('theme', () => {
  it("computes withAlpha('#ffffff', 0.4) as 'rgba(255, 255, 255, 0.4)'", () => {
    expect(withAlpha('#ffffff', 0.4)).toBe('rgba(255, 255, 255, 0.4)');
    expect(withAlpha('#000000', 0)).toBe('rgba(0, 0, 0, 0)');
    expect(withAlpha('#393938', 1)).toBe('rgba(57, 57, 56, 1)');
  });

  it('exports color shortcut equal to colors.light', () => {
    expect(color).toBe(colors.light);
  });
});
