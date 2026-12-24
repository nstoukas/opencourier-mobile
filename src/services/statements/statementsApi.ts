import AsyncStorage from '@react-native-async-storage/async-storage';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { Platform, Share } from 'react-native';
import { client } from '@app/services/Client';
import { apiUrl } from '@app/utilities/config';

// Spec 0050 (row 76): the rider's monthly statements. The server makes the files (the same sums as the
// Earnings screen); the app downloads one into its cache folder and opens the phone's own viewer or share
// sheet (cross check 1). Nothing is kept: the cache folder is the system's to clear.

export type StatementFormat = 'pdf' | 'csv';

// AC-1: the months offered, newest first (complete months since the rider joined).
export const fetchStatementMonths = async (): Promise<string[]> => {
  const { data } = await client.get('earnings/statements');
  return (data.result?.months ?? []) as string[];
};

// Row 352: a month's amount in cents, as its statement totals it.
type StatementAmount = { amountCents: number; currencyCode: string };

// By month ("2026-11"). A month the server could not work out is not in it. Its
// own request, as it takes longer than the list; an older server has no such
// address, and then it throws and the list stands without amounts.
export const fetchStatementAmounts = async (): Promise<
  Record<string, StatementAmount>
> => {
  const { data } = await client.get('earnings/statements/amounts');
  const amounts: ({ month: string } & StatementAmount)[] =
    data.result?.amounts ?? [];
  // An entry without a real amount is dropped: it would show as 0.
  // `Object.fromEntries` makes an object from pairs of [key, value].
  return Object.fromEntries(
    amounts
      .filter(one => Number.isInteger(one.amountCents))
      .map(one => [one.month, one]),
  );
};

const MIME: Record<StatementFormat, string> = {
  pdf: 'application/pdf',
  csv: 'text/csv',
};

// The file's address on the server; `lang` is the app's language (AC-6).
export const statementUrl = (
  month: string,
  format: StatementFormat,
  lang: 'el' | 'en',
): string =>
  `${apiUrl.replace(/\/$/, '')}/earnings/statements/${encodeURIComponent(
    month,
  )}?format=${format}&lang=${lang}`;

// Whether opening failed because no app on the phone opens such a file (row 380). `ENOAPP` is the code
// react-native-blob-util gives when Android finds none.
export const isNoAppForFile = (error: unknown): boolean =>
  (error as { code?: unknown } | null)?.code === 'ENOAPP';

// Downloads the statement with this session's token and hands it to the phone. The list request just
// before it went through the usual client, so an expired token has been renewed by then.
export const openStatement = async (
  month: string,
  format: StatementFormat,
  lang: 'el' | 'en',
  // Whether the rider still waits for it: a file that arrives after they went back opens nothing (spec 0090, AC-11).
  stillWanted: () => boolean = () => true,
): Promise<'opened' | 'notKept' | 'left'> => {
  // Spec 0078 (AC-9): a month leaves the list when the co-op no longer keeps its hours. The rider may be looking
  // at a list from before that. An answer with no list is a failure, never "not kept": it must not tell a rider
  // that their hours were deleted.
  const { data } = await client.get('earnings/statements');
  const months: unknown = data.result?.months;
  if (!Array.isArray(months)) {
    throw new Error('The list of statement months came without months');
  }
  if (!months.includes(month)) {
    return 'notKept';
  }
  const token = await AsyncStorage.getItem('token');
  const path = `${ReactNativeBlobUtil.fs.dirs.CacheDir}/statement-${month}.${format}`;
  const response = await ReactNativeBlobUtil.config({ path }).fetch(
    'GET',
    statementUrl(month, format, lang),
    token ? { Authorization: `Bearer ${token}` } : {},
  );
  const status = response.info().status;
  if (status !== 200) {
    // Review fix: an error body saved under the statement's name is not left behind.
    await ReactNativeBlobUtil.fs.unlink(response.path()).catch(() => undefined);
    throw new Error(`Statement download answered ${status}`);
  }
  if (!stillWanted()) {
    // The file stays, like an opened one: a second tap on the same statement may be writing or reading it.
    return 'left';
  }
  if (Platform.OS === 'android') {
    // Opens it in the phone's viewer (a PDF reader, a spreadsheet), from where the rider can share it.
    await ReactNativeBlobUtil.android.actionViewIntent(
      response.path(),
      MIME[format],
    );
  } else {
    await Share.share({ url: `file://${response.path()}` });
  }
  return 'opened';
};

// Review fix (row 76): a rider's statements leave the phone at logout and at a session end, like the rest
// of their data. Failures are ignored: the system may have cleared the cache already.
export const clearStatementFiles = async (): Promise<void> => {
  try {
    const dir = ReactNativeBlobUtil.fs.dirs.CacheDir;
    const names = await ReactNativeBlobUtil.fs.ls(dir);
    await Promise.all(
      names
        .filter(name => /^statement-\d{4}-\d{2}\.(pdf|csv)$/.test(name))
        .map(name =>
          ReactNativeBlobUtil.fs
            .unlink(`${dir}/${name}`)
            .catch(() => undefined),
        ),
    );
  } catch {
    // Nothing to clear.
  }
};
