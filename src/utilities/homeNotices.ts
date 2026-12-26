// `import type`: a TypeScript type only, removed when the app is built.
import type { Icon as PhosphorIcon } from 'phosphor-react-native';

// Spec 0084: Home's notices, the most urgent first. The place in this list is the order on screen.
const NOTICE_ORDER = [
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
  // Spec 0112: news about pay, never urgent, so it stands below what the rider must act on.
  'harsh-weather',
  'shift',
] as const;

// One of the words above. `typeof X[number]` makes a type from the list, so the two can't differ.
type NoticeKind = (typeof NOTICE_ORDER)[number];

export type NoticeTone = 'sos' | 'red' | 'yellow' | 'blue' | 'green';

export type HomeNotice = {
  // The kind and what it is about, so a changed figure is still the same notice (AC-20).
  id: string;
  kind: NoticeKind;
  tone: NoticeTone;
  icon: PhosphorIcon;
  title: string;
  line?: string;
  // Opens something: drawn with an arrow.
  onOpen?: () => void;
  // True when the line can be longer than the row: a tap then shows it whole (AC-14).
  tapToRead?: boolean;
  // Dismisses it: drawn with a cross.
  onDismiss?: () => void;
  // Read out by a screen reader as an alert.
  isAlert?: boolean;
};

const SHORT_WINDOW = 700;
const LARGE_LETTERS = 1.3;
// Two notices (about 72 each), the "+N" button (48) and the gaps between them.
const TWO_NOTICES_ROOM = 224;

// AC-13: how many show before "+N". `freeRoom` is the height between the bar and the panel: a tall
// panel leaves room for one only, or the "+N" button ends up half under it (row 403).
export const noticeLimit = (
  offerShown: boolean,
  windowHeight: number,
  fontScale: number,
  // `= Infinity`: left out, there is room enough.
  freeRoom: number = Infinity,
): number =>
  offerShown ||
  windowHeight < SHORT_WINDOW ||
  fontScale > LARGE_LETTERS ||
  freeRoom < TWO_NOTICES_ROOM
    ? 1
    : 2;

export const sortNotices = (notices: HomeNotice[]): HomeNotice[] =>
  // `sort` keeps the given order between two of one kind; the copy leaves the caller's list alone.
  [...notices].sort(
    (a, b) => NOTICE_ORDER.indexOf(a.kind) - NOTICE_ORDER.indexOf(b.kind),
  );

// The closed list: the first ones up to the limit, never two of one kind, so two refused steps can't
// hide that location is off (AC-13). Takes a sorted list.
export const splitNotices = (
  sorted: HomeNotice[],
  limit: number,
): { shown: HomeNotice[]; hidden: HomeNotice[] } => {
  const shown: HomeNotice[] = [];
  const hidden: HomeNotice[] = [];
  for (const notice of sorted) {
    const kindShown = shown.some(other => other.kind === notice.kind);
    if (shown.length < limit && !kindShown) {
      shown.push(notice);
    } else {
      hidden.push(notice);
    }
  }
  return { shown, hidden };
};
