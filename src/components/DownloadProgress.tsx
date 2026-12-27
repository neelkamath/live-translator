import { formatPercent } from '../i18n/format';
import { STRINGS, type Lang } from '../i18n/strings';

/** `progress` runs from 0 to 1. */
export const DownloadProgress = ({ lang, progress }: { lang: Lang; progress: number }) => (
  <>
    {/* Hidden so that screen readers don't read out every step. */}
    {STRINGS[lang].downloadingLanguage} <span aria-hidden>{formatPercent(progress, lang)}</span>
  </>
);
