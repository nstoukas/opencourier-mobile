import { hasServerText, renderServerText } from '@app/localization/serverText';
import { HowItWorks } from '@app/types/types';
import { coopDate, coopWhen } from '@app/utilities/timeWorked';

// One item of the list: `[number]` is the type of an array's items, and NonNullable drops its `undefined`.
type WeatherPeriod = NonNullable<HowItWorks['weatherPeriods']>[number];

type Translate = (key: string, options?: Record<string, unknown>) => string;

// Spec 0112 (AC-18): "Sat 26 Dec 15:00 to 17:00 · rain · +20%". The end's day shows when it is another one;
// the weather "other" says nothing, so it is left out.
export const weatherPeriodLine = (
  period: WeatherPeriod,
  t: Translate,
): string => {
  const from = Date.parse(period.from);
  const start = coopWhen(from, null);
  const weatherKey = `server.enum.harshWeather.${period.weather}`;
  return [
    period.to
      ? t('translations:time_worked_shift', {
          start,
          end: coopWhen(Date.parse(period.to), coopDate(from)),
        })
      : t('translations:how_weather_on_now', { start }),
    period.weather !== 'OTHER' && hasServerText(weatherKey)
      ? renderServerText(weatherKey)
      : '',
    `+${period.percent}%`,
  ]
    .filter(part => part !== '')
    .join(' · ');
};
