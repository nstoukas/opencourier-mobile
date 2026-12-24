import { PIN_MAX_ACCURACY_METRES } from '@app/hooks/useMoveDropoffPin';
import { ACCURACY_FLOOR_METRES } from '@app/utilities/arrival';
import { isSignalWeak, metresOff } from './weakSignal';

// Spec 0084 (AC-15): weak past 50 m (PIN_MAX_ACCURACY_METRES), good again at 30 m or better
// (ACCURACY_FLOOR_METRES), keeping the previous state between them.
describe('weakSignal (spec 0084, AC-15)', () => {
  it('uses the app own limits: 50 m upper and 30 m lower', () => {
    expect(PIN_MAX_ACCURACY_METRES).toBe(50);
    expect(ACCURACY_FLOOR_METRES).toBe(30);
  });

  it('Critical scenario (AC-15): fixes of 60, 40, 30 and 40 m -> shown, still shown, gone, still gone', () => {
    let weak = false;

    weak = isSignalWeak(weak, 60);
    expect(weak).toBe(true);

    weak = isSignalWeak(weak, 40);
    expect(weak).toBe(true);

    weak = isSignalWeak(weak, 30);
    expect(weak).toBe(false);

    weak = isSignalWeak(weak, 40);
    expect(weak).toBe(false);
  });

  it('checks exact boundary values at 50 m and 30 m', () => {
    // 50 m is not worse than 50 m -> stays good if good, stays weak if weak.
    expect(isSignalWeak(false, 50)).toBe(false);
    expect(isSignalWeak(true, 50)).toBe(true);
    // Just past 50 m -> becomes weak.
    expect(isSignalWeak(false, 50.1)).toBe(true);
    // Just above 30 m -> stays weak if already weak, stays good if good.
    expect(isSignalWeak(true, 30.1)).toBe(true);
    expect(isSignalWeak(false, 30.1)).toBe(false);
    // 30 m or better -> clears weak signal.
    expect(isSignalWeak(true, 30)).toBe(false);
    expect(isSignalWeak(true, 12)).toBe(false);
  });

  it('row 374: a fix asked for rough warns only past 150 m, and clears at 100 m', () => {
    expect(isSignalWeak(false, 100, true)).toBe(false);
    expect(isSignalWeak(false, 120, true)).toBe(false);
    expect(isSignalWeak(false, 150, true)).toBe(false);
    expect(isSignalWeak(false, 150.1, true)).toBe(true);
    // Once shown it stays between the two, and goes at 100 m.
    expect(isSignalWeak(true, 120, true)).toBe(true);
    expect(isSignalWeak(true, 100.1, true)).toBe(true);
    expect(isSignalWeak(true, 100, true)).toBe(false);
    expect(isSignalWeak(true, null, true)).toBe(false);
  });

  it('returns false when accuracy is null (no accuracy never warns, and clears prior weak state)', () => {
    expect(isSignalWeak(false, null)).toBe(false);
    expect(isSignalWeak(true, null)).toBe(false);
  });

  it('metresOff rounds accuracy up to the next 10 m so it never understates the error', () => {
    expect(metresOff(51)).toBe(60);
    expect(metresOff(60)).toBe(60);
    expect(metresOff(72.3)).toBe(80);
    expect(metresOff(80)).toBe(80);
    expect(metresOff(81)).toBe(90);
    expect(metresOff(101)).toBe(110);
  });
});
