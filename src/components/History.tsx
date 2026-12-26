import { useId, useRef, useState } from 'react';
import type { Conversation } from '../conversation/types';
import { langProps } from '../i18n/format';
import { STRINGS, type Lang } from '../i18n/strings';
import styles from './History.module.css';
import { HistoryEntry } from './HistoryEntry';
import { useDialog } from './useDialog';

interface Props {
  lang: Lang;
  conversations: Conversation[];
  currentId: number;
  onOpen: (id: number) => void;
  onDelete: (id: number) => void;
  onBackUp: () => void;
  /** Whether it worked. */
  onRestore: (file: File) => Promise<boolean>;
  onStartNew: () => void;
  onClose: () => void;
}

export const History = ({
  lang,
  conversations,
  currentId,
  onOpen,
  onDelete,
  onBackUp,
  onRestore,
  onStartNew,
  onClose,
}: Props) => {
  const titleId = useId();
  const dialog = useDialog(onClose);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [restored, setRestored] = useState<boolean | null>(null);
  const t = STRINGS[lang];
  return (
    <section {...dialog} {...langProps(lang)} aria-labelledby={titleId} className={styles.history}>
      <div className={styles.heading}>
        <h2 id={titleId} className={styles.title}>
          {t.history}
        </h2>
        <button type="button" className={styles.close} onClick={onClose}>
          {t.close}
        </button>
      </div>
      <div className={styles.list}>
        {!conversations.length && <p className={styles.empty}>{t.noConversations}</p>}
        {conversations.map((conversation) => {
          const { id } = conversation;
          return (
            <HistoryEntry
              key={id}
              lang={lang}
              conversation={conversation}
              current={id === currentId}
              confirming={id === confirmingId}
              onOpen={() => onOpen(id)}
              onAskToDelete={() => setConfirmingId(id)}
              onDelete={() => {
                onDelete(id);
                // The button that had focus is about to go.
                dialog.ref.current?.focus();
              }}
              onCancel={() => setConfirmingId(null)}
            />
          );
        })}
      </div>
      <div className={styles.footer}>
        <p role="status" className={styles.result}>
          {restored !== null && (restored ? t.restored : t.restoreFailed)}
        </p>
        <button type="button" className={styles.startNew} onClick={onStartNew}>
          {t.newConversation}
        </button>
        <div className={styles.backup}>
          {conversations.length > 0 && (
            <button type="button" className={styles.backupAction} onClick={onBackUp}>
              {t.backUp}
            </button>
          )}
          <button type="button" className={styles.backupAction} onClick={() => fileInput.current?.click()}>
            {t.restore}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={async ({ currentTarget }) => {
              const file = currentTarget.files?.[0];
              // Otherwise choosing the same file again would do nothing.
              currentTarget.value = '';
              setRestored(null);
              if (file) setRestored(await onRestore(file));
            }}
          />
        </div>
      </div>
    </section>
  );
};
