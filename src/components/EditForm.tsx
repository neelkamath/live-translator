import { useEffect, useRef, useState } from 'react';
import { langProps } from '../i18n/format';
import { STRINGS, type Lang } from '../i18n/strings';
import styles from './EditForm.module.css';
import { focusAtEnd } from './focusAtEnd';

interface Props {
  lang: Lang;
  text: string;
  onSave: (text: string) => void;
  onCancel: () => void;
}

export const EditForm = ({ lang, text, onSave, onCancel }: Props) => {
  const [draft, setDraft] = useState(text);
  const form = useRef<HTMLDivElement>(null);
  const t = STRINGS[lang];

  // Runs after the thread's own scrolling, so that Save and Cancel end up in view too.
  useEffect(() => {
    form.current?.scrollIntoView({ block: 'nearest' });
  }, []);

  return (
    <div ref={form} {...langProps(lang)} className={styles.form}>
      <textarea
        ref={focusAtEnd}
        className={styles.text}
        aria-label={t.edit}
        rows={3}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      <div className={styles.actions}>
        <button type="button" className={styles.save} onClick={() => onSave(draft)}>
          {t.save}
        </button>
        <button type="button" className={styles.cancel} onClick={onCancel}>
          {t.cancel}
        </button>
      </div>
    </div>
  );
};
