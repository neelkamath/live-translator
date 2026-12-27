import type { Lang } from './strings';

export const dirOf = (lang: Lang) => (lang === 'ar' ? 'rtl' : 'ltr');

/** Spread onto an element whose text is in `lang`. */
export const langProps = (lang: Lang) => ({ lang, dir: dirOf(lang) });

export const capitalize = (text: string, locale: Lang) => text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);

/** The name of `lang`, written in `locale`. */
export const languageName = (lang: Lang, locale: Lang) =>
  capitalize(new Intl.DisplayNames([locale], { type: 'language' }).of(lang) ?? lang, locale);

export const formatTime = (timestamp: number, locale: Lang) =>
  new Date(timestamp).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });

export const formatPercent = (fraction: number, locale: Lang) =>
  new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(fraction);

export const formatMegabytes = (bytes: number, locale: Lang) =>
  new Intl.NumberFormat(locale, { style: 'unit', unit: 'megabyte', maximumFractionDigits: 0 }).format(Math.ceil(bytes / 1e6));

const DAY_MS = 24 * 60 * 60 * 1000;

/** "Today", "Yesterday", or a short date. */
export const formatDay = (timestamp: number, locale: Lang) => {
  const midnight = (time: number) => new Date(time).setHours(0, 0, 0, 0);
  const daysAgo = Math.round((midnight(Date.now()) - midnight(timestamp)) / DAY_MS);
  const day =
    daysAgo < 2
      ? new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(-daysAgo, 'day')
      : new Date(timestamp).toLocaleDateString(locale, { month: 'short', day: 'numeric' });
  return capitalize(day, locale);
};
