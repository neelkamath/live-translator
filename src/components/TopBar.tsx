import { langProps } from '../i18n/format';
import { STRINGS, type Lang } from '../i18n/strings';
import { HistoryIcon, PlusIcon } from './Icon';
import styles from './TopBar.module.css';

interface Props {
  lang: Lang;
  onOpenHistory: () => void;
  onStartNew: () => void;
}

export const TopBar = ({ lang, onOpenHistory, onStartNew }: Props) => (
  <div {...langProps(lang)} className={styles.bar}>
    <button type="button" className={styles.action} onClick={onOpenHistory}>
      <HistoryIcon size={20} />
      <span>{STRINGS[lang].history}</span>
    </button>
    <button type="button" className={styles.action} onClick={onStartNew}>
      <PlusIcon size={20} />
      <span>{STRINGS[lang].newConversation}</span>
    </button>
  </div>
);
