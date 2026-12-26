import type { PerSide, Side } from '../conversation/types';
import { langProps } from '../i18n/format';
import { STRINGS, type Lang } from '../i18n/strings';
import { MicIcon, PlayIcon, StopIcon } from './Icon';
import styles from './TalkControls.module.css';

interface Props {
  langs: PerSide<Lang>;
  /** The side being heard right now. */
  speaking: Side | null;
  autoListening: boolean;
  onTalk: (side: Side) => void;
  onCompose: (side: Side) => void;
  onToggleListening: () => void;
}

export const TalkControls = ({ langs, speaking, autoListening, onTalk, onCompose, onToggleListening }: Props) => {
  const label = autoListening ? 'stop' : 'start';

  const speaker = (side: Side) => {
    const t = STRINGS[langs[side]];
    return (
      <div {...langProps(langs[side])} data-side={side} className={styles.speaker}>
        <button type="button" className={styles.talk} aria-pressed={speaking === side} onClick={() => onTalk(side)}>
          <MicIcon size={26} />
          <span>{speaking === side ? t.listening : t.speak}</span>
        </button>
        <button type="button" className={styles.type} onClick={() => onCompose(side)}>
          {t.typeInstead}
        </button>
      </div>
    );
  };

  return (
    <footer className={styles.controls}>
      {speaker('left')}
      <button type="button" className={styles.toggle} aria-pressed={autoListening} onClick={onToggleListening}>
        {autoListening ? <StopIcon size={22} className={styles.toggleIcon} /> : <PlayIcon size={22} className={styles.toggleIcon} />}
        <span lang={langs.left}>{STRINGS[langs.left][label]}</span>
        <span lang={langs.right}>{STRINGS[langs.right][label]}</span>
      </button>
      {speaker('right')}
    </footer>
  );
};
