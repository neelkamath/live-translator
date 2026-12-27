import { formatMegabytes, formatPercent } from '../i18n/format';
import { STRINGS, type Lang } from '../i18n/strings';
import type { Download } from '../offline/downloads';
import { CheckIcon, DownloadIcon } from './Icon';
import styles from './LanguageDownload.module.css';

interface Props {
  locale: Lang;
  download: Download;
  /** The element that names the language. */
  describedBy: string;
  onDownload: () => void;
}

/** Downloads a language ahead of time, or shows that it is already here. */
export const LanguageDownload = ({ locale, download, describedBy, onDownload }: Props) => {
  const t = STRINGS[locale];
  switch (download.status) {
    case 'missing': {
      const size = formatMegabytes(download.bytes, locale);
      return (
        <button
          type="button"
          className={styles.download}
          aria-label={`${t.download} (${size})`}
          aria-describedby={describedBy}
          onClick={onDownload}
        >
          {size}
          <DownloadIcon size={20} />
        </button>
      );
    }
    case 'downloading':
      return (
        <span
          role="progressbar"
          className={styles.progress}
          aria-label={t.downloadingLanguage}
          aria-describedby={describedBy}
          aria-valuenow={Math.round(download.progress * 100)}
        >
          {formatPercent(download.progress, locale)}
        </span>
      );
    case 'failed':
      return (
        <button type="button" className={styles.tryAgain} aria-describedby={describedBy} onClick={onDownload}>
          {t.tryAgain}
        </button>
      );
    case 'done':
      return (
        <span role="img" className={styles.done} aria-label={t.downloaded} aria-describedby={describedBy}>
          <CheckIcon size={20} />
        </span>
      );
  }
};
