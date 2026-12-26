import { useEffect, useId, useRef, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import type { Conversation } from '../conversation/types';
import { formatDay, langProps } from '../i18n/format';
import { STRINGS, type Lang } from '../i18n/strings';
import styles from './HistoryEntry.module.css';
import { TrashIcon } from './Icon';

interface Props {
  lang: Lang;
  conversation: Conversation;
  current: boolean;
  /** Asking whether to delete it. */
  confirming: boolean;
  onOpen: () => void;
  onAskToDelete: () => void;
  onDelete: () => void;
  onCancel: () => void;
}

export const HistoryEntry = ({
  lang,
  conversation,
  current,
  confirming,
  onOpen,
  onAskToDelete,
  onDelete,
  onCancel,
}: Props) => {
  const openingId = useId();
  const deleteButton = useRef<HTMLButtonElement>(null);
  const { langs, messages, startedAt } = conversation;
  const [first] = messages;
  // Titles are for the person on the right, whoever spoke first.
  const { lang: openingLang, text } = first.translation?.lang === langs.right ? first.translation : first;
  const t = STRINGS[lang];

  const opening = (
    <span id={openingId} {...langProps(openingLang)} className={styles.opening}>
      {text}
    </span>
  );

  if (confirming) {
    return (
      <div data-current={current} className={styles.entry}>
        <Confirmation
          lang={lang}
          onDelete={onDelete}
          onCancel={() => {
            // The button has to be back before it can take focus.
            flushSync(onCancel);
            deleteButton.current?.focus();
          }}
        >
          {opening}
        </Confirmation>
      </div>
    );
  }

  return (
    <div data-current={current} className={styles.entry}>
      <button type="button" className={styles.open} aria-current={current} onClick={onOpen}>
        {opening}
        <span className={styles.details}>
          <span>{`${STRINGS[langs.left].name} · ${STRINGS[langs.right].name}`}</span>
          <span>{formatDay(startedAt, lang)}</span>
        </span>
      </button>
      <button
        ref={deleteButton}
        type="button"
        className={styles.askToDelete}
        aria-label={t.delete}
        aria-describedby={openingId}
        onClick={onAskToDelete}
      >
        <TrashIcon size={20} />
      </button>
    </div>
  );
};

interface ConfirmationProps extends Pick<Props, 'lang' | 'onDelete' | 'onCancel'> {
  children: ReactNode;
}

const Confirmation = ({ lang, onDelete, onCancel, children }: ConfirmationProps) => {
  const questionId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const t = STRINGS[lang];

  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest' });
  }, []);

  return (
    <div
      ref={ref}
      role="group"
      aria-labelledby={questionId}
      className={styles.confirmation}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        // Otherwise the whole history would close.
        event.stopPropagation();
        onCancel();
      }}
    >
      {children}
      <span id={questionId} className={styles.question}>
        {t.deleteQuestion}
      </span>
      <div className={styles.actions}>
        <button type="button" className={styles.delete} onClick={onDelete}>
          {t.delete}
        </button>
        <button type="button" autoFocus className={styles.cancel} onClick={onCancel}>
          {t.cancel}
        </button>
      </div>
    </div>
  );
};
