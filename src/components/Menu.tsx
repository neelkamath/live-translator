import { useId, useState } from 'react';
import type { Conversation } from '../conversation/types';
import { langProps } from '../i18n/format';
import { STRINGS, type Lang } from '../i18n/strings';
import { HistoryEntry } from './HistoryEntry';
import { PlusIcon } from './Icon';
import styles from './Menu.module.css';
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

/** Starts a conversation, or goes to one there already is. */
export const Menu = ({ lang, conversations, currentId, onOpen, onDelete, onStartNew, onClose }: Props) => {
  const titleId = useId();
  const dialog = useDialog(onClose);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
  const t = STRINGS[lang];
  return (
    <div
      {...langProps(lang)}
      className={styles.scrim}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section {...dialog} aria-labelledby={titleId} className={styles.menu}>
        <div className={styles.heading}>
          <h2 id={titleId} className={styles.title}>
            {t.menu}
          </h2>
          <button type="button" className={styles.close} onClick={onClose}>
            {t.close}
          </button>
        </div>
        <button type="button" className={styles.startNew} onClick={onStartNew}>
          <PlusIcon size={20} />
          {t.newConversation}
        </button>
        <h3 className={styles.history}>{t.history}</h3>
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
      </section>
    </div>
  );
};
