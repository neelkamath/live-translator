import { isListeningToBoth, isPaused, type State } from '../conversation/reducer';
import { langProps } from '../i18n/format';
import { STRINGS, type Lang } from '../i18n/strings';
import { DownloadProgress } from './DownloadProgress';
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
  const { notice, current, listening } = state;
  const download = listening?.finishing ? null : (listening?.download ?? null);
  if (!isListeningToBoth(state) && !notice && download === null) return null;

  const note = (lang: Lang) => {
    const t = STRINGS[lang];
    if (notice) return t[NOTICES[notice]];
    if (isPaused(state)) return t.paused;
    return download === null ? t.listening : <DownloadProgress lang={lang} progress={download} />;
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
