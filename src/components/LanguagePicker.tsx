import { useId } from 'react';
import type { Side } from '../conversation/types';
import { langProps, languageName } from '../i18n/format';
import { LANGS, STRINGS, type Lang } from '../i18n/strings';
import { downloadLanguage, useDownloads } from '../offline/downloads';
import { LanguageDownload } from './LanguageDownload';
import styles from './LanguagePicker.module.css';
import { useDialog } from './useDialog';

interface Props {
  side: Side;
  selected: Lang;
  onChoose: (lang: Lang) => void;
  onClose: () => void;
}

export const LanguagePicker = ({ side, selected, onChoose, onClose }: Props) => {
  const titleId = useId();
  const dialog = useDialog(onClose);
  const downloads = useDownloads();
  const t = STRINGS[selected];
  return (
    <div className={styles.scrim}>
      <section {...dialog} {...langProps(selected)} data-side={side} aria-labelledby={titleId} className={styles.sheet}>
        <div className={styles.heading}>
          <h2 id={titleId} className={styles.title}>
            {t.chooseLanguage}
          </h2>
          <button type="button" className={styles.cancel} onClick={onClose}>
            {t.cancel}
          </button>
        </div>
        <p className={styles.worksOffline}>{t.worksOffline}</p>
        <div className={styles.languages}>
          {LANGS.map((lang) => {
            const download = downloads[lang];
            const nameId = `${titleId}-${lang}`;
            return (
              <div key={lang} data-selected={lang === selected} className={styles.row}>
                <button
                  id={nameId}
                  type="button"
                  className={styles.language}
                  aria-pressed={lang === selected}
                  onClick={() => onChoose(lang)}
                >
                  <span lang={lang}>{STRINGS[lang].name}</span>
                  {lang !== 'en' && (
                    <span lang="en" className={styles.englishName}>
                      {languageName(lang, 'en')}
                    </span>
                  )}
                </button>
                {download && (
                  <LanguageDownload
                    locale={selected}
                    download={download}
                    describedBy={nameId}
                    onDownload={() => {
                      downloadLanguage(lang);
                      // The button that had focus is about to go.
                      dialog.ref.current?.focus();
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
