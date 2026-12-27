import { useId, useState } from 'react';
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
  onStartNew: () => void;
  onClose: () => void;
}

export const History = ({ lang, conversations, currentId, onOpen, onDelete, onStartNew, onClose }: Props) => {
  const titleId = useId();
  const dialog = useDialog(onClose);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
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
        <button type="button" className={styles.startNew} onClick={onStartNew}>
          {t.newConversation}
        </button>
      </div>
    </section>
  );
};
