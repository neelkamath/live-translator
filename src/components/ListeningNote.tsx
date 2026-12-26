import { isListeningToBoth, isPaused, type State } from '../conversation/reducer';
import { langProps } from '../i18n/format';
import { STRINGS, type Lang } from '../i18n/strings';
import styles from './ListeningNote.module.css';

const NOTICES = {
  silence: 'stoppedAfterSilence',
  blocked: 'microphoneBlocked',
  noMicrophone: 'noMicrophone',
  unsupported: 'speechUnavailable',
  failed: 'speechFailed',
} as const;

/** Tells both people whether they are being listened to, or why not. */
export const ListeningNote = ({ state }: { state: State }) => {
  const { notice, current } = state;
  if (!isListeningToBoth(state) && !notice) return null;

  const note = (lang: Lang) => {
    const t = STRINGS[lang];
    if (notice) return t[NOTICES[notice]];
    return isPaused(state) ? t.paused : t.listening;
  };
  const { left, right } = current.langs;

  return (
    <div role="status" className={styles.note}>
      <span {...langProps(left)}>{note(left)}</span>
      <span {...langProps(right)} className={styles.right}>
        {note(right)}
      </span>
    </div>
  );
};
