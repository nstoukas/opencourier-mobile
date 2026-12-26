import { SirenIcon } from 'phosphor-react-native/src/icons/Siren';
import {
  HomeNotice,
  noticeLimit,
  sortNotices,
  splitNotices,
} from './homeNotices';

const notice = (
  kind: HomeNotice['kind'],
  id: string = kind,
  title: string = kind,
): HomeNotice => ({
  id,
  kind,
  tone: 'yellow',
  icon: SirenIcon,
  title,
});

// Spec 0084 (AC-13): exact notice priority order, max shown count, and no duplicate kinds when closed.
describe('homeNotices utilities (spec 0084, AC-13)', () => {
  describe('sortNotices', () => {
    it('orders all 15 notice kinds in the exact table priority, most urgent first (spec 0084, spec 0112)', () => {
      const expectedOrder: HomeNotice['kind'][] = [
        'sos',
        'step-refused',
        'job-cancelled',
        'job-taken-away',
        'location-off',
        'connection',
        'removal-answered',
        'dispatch-stopped',
        'dispatch-stops-soon',
        'weak-signal',
        'route',
        'job-done',
        'offer-ended',
        'harsh-weather',
        'shift',
      ];

      // Pass them in reverse order to prove sortNotices enforces the table order.
      const reversed = [...expectedOrder].reverse().map(kind => notice(kind));
      const sorted = sortNotices(reversed);

      expect(sorted.map(n => n.kind)).toEqual(expectedOrder);
      // Must not mutate the caller's array.
      expect(reversed[0].kind).toBe('shift');
    });

    it('places harsh-weather after every actionable notice and before shift', () => {
      const sorted = sortNotices([
        notice('shift'),
        notice('harsh-weather'),
        notice('offer-ended'),
        notice('weak-signal'),
        notice('dispatch-stopped'),
      ]);

      expect(sorted.map(n => n.kind)).toEqual([
        'dispatch-stopped',
        'weak-signal',
        'offer-ended',
        'harsh-weather',
        'shift',
      ]);
    });

    it('keeps the original relative order between two notices of the same kind', () => {
      const first = notice('step-refused', 'step-refused-1', 'First');
      const second = notice('step-refused', 'step-refused-2', 'Second');
      const sorted = sortNotices([
        notice('shift'),
        first,
        second,
        notice('sos'),
      ]);

      expect(sorted.map(n => n.id)).toEqual([
        'sos',
        'step-refused-1',
        'step-refused-2',
        'shift',
      ]);
    });
  });

  describe('noticeLimit', () => {
    it('allows 2 notices when there is no offer, window >= 700, and fontScale <= 1.3', () => {
      expect(noticeLimit(false, 700, 1)).toBe(2);
      expect(noticeLimit(false, 844, 1.3)).toBe(2);
    });

    it('drops to 1 notice when an offer is shown, window is under 700, or fontScale is over 1.3', () => {
      expect(noticeLimit(true, 844, 1)).toBe(1);
      expect(noticeLimit(false, 699, 1)).toBe(1);
      expect(noticeLimit(false, 844, 1.31)).toBe(1);
    });

    // Row 403: a tall job panel would leave the "+N" button half under it.
    it('drops to 1 notice when the room between the bar and the panel is under 224', () => {
      expect(noticeLimit(false, 844, 1, 223)).toBe(1);
      expect(noticeLimit(false, 844, 1, -10)).toBe(1);
      expect(noticeLimit(false, 844, 1, 224)).toBe(2);
      expect(noticeLimit(false, 844, 1, 600)).toBe(2);
      expect(noticeLimit(true, 844, 1, 600)).toBe(1);
    });
  });

  describe('splitNotices', () => {
    it('Critical scenario (AC-13): eight distinct notices at limit 2 -> first 2 shown, remaining 6 hidden in order', () => {
      const eight = sortNotices([
        notice('shift'),
        notice('route'),
        notice('weak-signal'),
        notice('dispatch-stopped'),
        notice('connection'),
        notice('location-off'),
        notice('step-refused'),
        notice('sos'),
      ]);

      const { shown, hidden } = splitNotices(eight, 2);
      expect(shown.map(n => n.kind)).toEqual(['sos', 'step-refused']);
      expect(hidden.map(n => n.kind)).toEqual([
        'location-off',
        'connection',
        'dispatch-stopped',
        'weak-signal',
        'route',
        'shift',
      ]);
    });

    it('never puts two notices of the same kind in the closed list (two refused steps cannot hide location-off)', () => {
      const sorted = sortNotices([
        notice('step-refused', 'step-refused-1'),
        notice('step-refused', 'step-refused-2'),
        notice('location-off', 'location-off'),
        notice('shift', 'shift'),
      ]);

      const { shown, hidden } = splitNotices(sorted, 2);

      // Shown gets the first refused step + location-off; the second refused step goes to hidden!
      expect(shown.map(n => n.id)).toEqual(['step-refused-1', 'location-off']);
      expect(hidden.map(n => n.id)).toEqual(['step-refused-2', 'shift']);
    });

    it('shows only 1 notice when every available notice is of the same kind', () => {
      const sorted = sortNotices([
        notice('removal-answered', 'removal-1'),
        notice('removal-answered', 'removal-2'),
      ]);

      const { shown, hidden } = splitNotices(sorted, 2);
      expect(shown.map(n => n.id)).toEqual(['removal-1']);
      expect(hidden.map(n => n.id)).toEqual(['removal-2']);
    });

    it('Critical scenario (AC-13): four notices with an offer (limit 1) -> 1 shown, 3 hidden', () => {
      const sorted = sortNotices([
        notice('location-off'),
        notice('connection'),
        notice('route'),
        notice('shift'),
      ]);

      const { shown, hidden } = splitNotices(sorted, 1);
      expect(shown.map(n => n.kind)).toEqual(['location-off']);
      expect(hidden.map(n => n.kind)).toEqual(['connection', 'route', 'shift']);
    });

    it('returns empty shown and hidden for an empty list', () => {
      expect(splitNotices([], 2)).toEqual({ shown: [], hidden: [] });
    });
  });
});
