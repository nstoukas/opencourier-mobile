import moment from 'moment';

// Spec 0027: an Athens date ("2026-11-07") as "Sat 7 Nov", or in Greek "Σαβ 7 Νοε". Read from the text
// itself, so the phone's own time zone can never move the day. Row 237: in the app's language (moment's
// locale, which `setAppLocale` switches with it); it used to be English whatever the language.
export const dayLabel = (date: string): string => {
  const day = moment(date, 'YYYY-MM-DD', true);
  return day.isValid() ? day.format('ddd D MMM') : date;
};
