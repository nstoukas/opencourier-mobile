import en from './en/translations';
import el from './el/translations';
import { APP_LANGUAGES } from './appLanguage';
import { SETTINGS_ROWS } from '@app/screens/Settings/Settings';
import { CHANNEL_NAME_KEYS } from '@app/services/notifications/channelNames';
import { RingCheckId, RingProblem } from '@app/services/ringCheck';
import {
  EarningsMode,
  END_LABEL_KEYS,
  REASON_KEYS,
} from '@app/utilities/earnings';
import { BoxSize } from '@app/utilities/boxSize';
import { SPLIT_SIZES } from '@app/utilities/splitRequest';
import { COMPLAINT_CATEGORIES } from '@app/utilities/complaints';
import { CUSTOMER_SMS_PRESETS } from '@app/utilities/jobContact';
import { CourierStatusValue, StatusChangeCause } from '@app/types/timeWorked';
import { TimelineWho } from '@app/types/earnings';
import {
  ComplaintFinding,
  MapLinkingOptions,
  UserStatus,
} from '@app/types/types';

// Row 436: `usedKeys.test.ts` skips any translation key built from a variable
// (such as ``translations:ring_problem_${problem}``). This guard collects every
// key the app builds dynamically and checks that both English and Greek have
// non-empty words for it.

// `Record<Union, true>` makes TypeScript fail if a new union member is added
// without adding it here too.
const keysOf = <T extends string>(map: Record<T, true>): T[] =>
  Object.keys(map) as T[];

const RING_PROBLEMS = keysOf<RingProblem>({
  notifications_off: true,
  offer_alerts_off: true,
  full_screen_off: true,
  phone_silent: true,
  phone_vibrate: true,
  do_not_disturb: true,
  battery_optimised: true,
});

const RING_CHECK_IDS = keysOf<RingCheckId>({
  notifications: true,
  offer_alerts: true,
  full_screen: true,
  sound: true,
  battery: true,
});

const BOX_SIZES = keysOf<BoxSize>({
  SMALL: true,
  MEDIUM: true,
  LARGE: true,
});

const TIME_WORKED_STATUSES = keysOf<CourierStatusValue>({
  ONLINE: true,
  OFFLINE: true,
  LAST_CALL: true,
});

const TIME_WORKED_CAUSES = [
  ...keysOf<StatusChangeCause>({
    RIDER: true,
    ADMIN: true,
    CUT_OFF: true,
    LAST_CALL_ACCEPTED: true,
    SYSTEM_START: true,
  }),
  // ShiftJobs appends `_ADMIN` when `cause === 'CUT_OFF' && change.byAdmin`.
  'CUT_OFF_ADMIN',
];

const EARNINGS_MODES = keysOf<EarningsMode>({
  day: true,
  week: true,
});

const TIMELINE_WHO = keysOf<TimelineWho>({
  YOU: true,
  RESTAURANT: true,
  DISPATCH: true,
  SYSTEM: true,
});

const COMPLAINT_FINDINGS = keysOf<ComplaintFinding>({
  NO_FAULT: true,
  UPHELD: true,
  UNCLEAR: true,
});

// Keys passed into `authFailure()` in `src/utilities/authErrors.ts`; each one
// looks up both `<key>` and `<key>_line`.
const AUTH_FAILURE_KEYS = [
  'auth_no_connection',
  'auth_too_many',
  'auth_wrong_login',
  'auth_reset_off',
  'auth_wrong_code',
  'auth_other',
];

const DYNAMIC_GROUPS: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['ring_problem_*', RING_PROBLEMS.map(p => `ring_problem_${p}`)],
  ['ring_check_label_*', RING_CHECK_IDS.map(id => `ring_check_label_${id}`)],
  ['split_size_*', SPLIT_SIZES.map(size => `split_size_${size}`)],
  ['box_size_order_*', BOX_SIZES.map(size => `box_size_order_${size}`)],
  ['item_size_*', BOX_SIZES.map(size => `item_size_${size}`)],
  [
    'time_worked_status_*',
    TIME_WORKED_STATUSES.map(status => `time_worked_status_${status}`),
  ],
  [
    'time_worked_cause_*',
    TIME_WORKED_CAUSES.map(cause => `time_worked_cause_${cause}`),
  ],
  [
    'earnings_mode_* and period arrows',
    [
      ...EARNINGS_MODES.map(mode => `earnings_mode_${mode}`),
      'earnings_previous_period',
      'earnings_next_period',
    ],
  ],
  ['earnings_who_*', TIMELINE_WHO.map(who => `earnings_who_${who}`)],
  [
    'complaint_category_*',
    [...new Set(Object.values(COMPLAINT_CATEGORIES).flat())].map(
      category => `complaint_category_${category}`,
    ),
  ],
  [
    'complaint_finding_*',
    COMPLAINT_FINDINGS.map(finding => `complaint_finding_${finding}`),
  ],
  [
    'emergency_contact_* and _line',
    ['saved', 'removed'].flatMap(outcome => [
      `emergency_contact_${outcome}`,
      `emergency_contact_${outcome}_line`,
    ]),
  ],
  ['language_name_*', APP_LANGUAGES.map(lang => `language_name_${lang}`)],
  [
    'auth failures and _line',
    AUTH_FAILURE_KEYS.flatMap(key => [key, `${key}_line`]),
  ],
  [
    'session_ended and session_credentials (_title and _body)',
    ['session_ended', 'session_credentials'].flatMap(key => [
      `${key}_title`,
      `${key}_body`,
    ]),
  ],
  ['TabBar', ['tab_map', 'earnings', 'settings', 'tab_more']],
  [
    'Home (offer buttons and rider status)',
    [
      'add_on_offer_accept',
      'add_on_offer_hold_hint',
      'stack_offer_accept',
      'stack_offer_hold_hint',
      'accept',
      'accept_hold_hint',
      ...Object.values(UserStatus).map(status => status.toLowerCase()),
    ],
  ],
  [
    'HowItWorks sections',
    [
      'how_offers',
      'how_pay',
      'how_person_decides',
      'how_app_records',
      'how_time_worked',
      'how_earnings_figures',
    ],
  ],
  [
    'Account rows and details',
    [
      'account_field_phoneNumber',
      'account_field_email',
      'change_password',
      'signed_in_phones',
      'account_changes',
      'how_title',
      'privacy_notice',
      'licenses',
    ],
  ],
  [
    'AccountChanges fields',
    [
      'account_field_firstName',
      'account_field_lastName',
      'account_field_phoneNumber',
      'account_field_email',
      'account_field_emergencyContactName',
      'account_field_emergencyContactPhone',
      'account_field_deliverySetting',
    ],
  ],
  ['SETTINGS_ROWS', [...SETTINGS_ROWS]],
  ['CHANNEL_NAME_KEYS', Object.values(CHANNEL_NAME_KEYS)],
  ['END_LABEL_KEYS', Object.values(END_LABEL_KEYS)],
  ['REASON_KEYS (PayLines)', Object.values(REASON_KEYS)],
  ['CUSTOMER_SMS_PRESETS', CUSTOMER_SMS_PRESETS.map(preset => preset.key)],
  ['MapLinkingOptions', Object.values(MapLinkingOptions)],
  [
    'ReviewBox topics',
    ['review_topic_offer', 'review_topic_pay', 'review_topic_other'],
  ],
  [
    'SosStateView states',
    [
      'sos_ended_by_coop',
      'sos_ended_line',
      'sos_no_signal_title',
      'sos_no_signal_line',
      'sos_no_signal_no_position',
      'sos_alerting',
      'sos_alerting_line',
      'sos_alerted',
      'sos_no_location',
      'sos_finding_line',
      'sos_sharing_note',
    ],
  ],
];

const LANGUAGES: ReadonlyArray<readonly [string, Record<string, unknown>]> = [
  ['en', en as Record<string, unknown>],
  ['el', el as Record<string, unknown>],
];

const hasWords = (table: Record<string, unknown>, key: string): boolean => {
  const value = table[key];
  return typeof value === 'string' && value.trim().length > 0;
};

describe('every dynamically built translation key has words in both languages (Row 436)', () => {
  it('checks every expected group non-vacuously', () => {
    const allKeys = DYNAMIC_GROUPS.flatMap(([, keys]) => keys);
    expect(allKeys.length).toBeGreaterThan(100);
    expect(allKeys).toContain('ring_problem_phone_silent');
    expect(allKeys).toContain('auth_other_line');
    expect(allKeys).toContain('session_credentials_body');
    expect(allKeys).toContain('tab_map');
  });

  describe.each(LANGUAGES)('in %s', (_lang, table) => {
    it.each(DYNAMIC_GROUPS)('%s', (_group, keys) => {
      expect(keys.length).toBeGreaterThan(0);
      const missing = keys.filter(key => !hasWords(table, key));
      expect(missing).toEqual([]);
    });
  });
});
