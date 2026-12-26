import { useState } from 'react';
import type { Side } from '../conversation/types';
import { langProps } from '../i18n/format';
import { STRINGS, type Lang } from '../i18n/strings';
import styles from './Composer.module.css';
import { focusAtEnd } from './focusAtEnd';

interface Props {
  side: Side;
  lang: Lang;
  onSend: (text: string) => void;
  onCancel: () => void;
}

export const Composer = ({ side, lang, onSend, onCancel }: Props) => {
  const [draft, setDraft] = useState('');
  const t = STRINGS[lang];
  return (
    <div {...langProps(lang)} data-side={side} className={styles.composer}>
      <textarea
        ref={focusAtEnd}
        className={styles.text}
        aria-label={t.typeInstead}
        placeholder={t.typeInstead}
        rows={2}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      <div className={styles.actions}>
        <button type="button" className={styles.send} onClick={() => onSend(draft)}>
          {t.send}
        </button>
        <button type="button" className={styles.cancel} onClick={onCancel}>
          {t.cancel}
        </button>
      </div>
    </div>
  );
};
