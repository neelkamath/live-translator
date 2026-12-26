import { useId } from 'react';
import type { Side } from '../conversation/types';
import { langProps } from '../i18n/format';
import { LANGS, STRINGS, type Lang } from '../i18n/strings';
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
        <div className={styles.languages}>
          {LANGS.map((lang) => (
            <button
              key={lang}
              type="button"
              lang={lang}
              className={styles.language}
              aria-pressed={lang === selected}
              onClick={() => onChoose(lang)}
            >
              {STRINGS[lang].name}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
