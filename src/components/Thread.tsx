import { useEffect, useLayoutEffect, useRef, type Dispatch } from 'react';
import { isListeningToBoth, type Action, type State } from '../conversation/reducer';
import { langProps } from '../i18n/format';
import { STRINGS } from '../i18n/strings';
import { LiveMessage, SentMessage } from './Message';
import styles from './Thread.module.css';

interface Props {
  state: State;
  dispatch: Dispatch<Action>;
}

export const Thread = ({ state, dispatch }: Props) => {
  const { current, live, field, notice } = state;
  const autoListening = isListeningToBoth(state);
  const { id, langs, messages } = current;
  const ref = useRef<HTMLElement>(null);

  const scrollToEnd = () => {
    const thread = ref.current;
    if (thread) thread.scrollTop = thread.scrollHeight;
  };

  useLayoutEffect(scrollToEnd, [id, messages.length, live, autoListening, notice]);

  // A keyboard, for one, takes its room from the bottom, which is where people are looking.
  useEffect(() => {
    const thread = ref.current!;
    let height = thread.clientHeight;
    const observer = new ResizeObserver(() => {
      const lost = height - thread.clientHeight;
      height = thread.clientHeight;
      if (lost <= 0) return;
      thread.scrollTop += lost;
      const focused = document.activeElement;
      if (thread.contains(focused)) focused?.closest('[data-side]')?.scrollIntoView({ block: 'nearest' });
    });
    observer.observe(thread);
    return () => observer.disconnect();
  }, []);

  return (
    <main ref={ref} aria-live="polite" aria-busy={live !== null} className={styles.thread}>
      {messages.map((message, index) => (
        <SentMessage
          key={message.id}
          message={message}
          langs={langs}
          editing={field?.kind === 'edit' && field.messageId === message.id}
          onEdit={() => dispatch({ type: 'openField', field: { kind: 'edit', messageId: message.id } })}
          onSave={(text) => dispatch({ type: 'saveEdit', message, text })}
          onCancel={() => dispatch({ type: 'closeField' })}
          onSwitchSide={() => dispatch({ type: 'switchSide', message })}
          onTranslated={(translation) => dispatch({ type: 'translated', message, translation })}
          onSettled={index === messages.length - 1 ? scrollToEnd : undefined}
        />
      ))}
      {live && <LiveMessage key={`${live.id}-${live.transcripts[0].lang}`} utterance={live} langs={langs} onSettled={scrollToEnd} />}
      {!messages.length && !live && !autoListening && (
        <div className={styles.empty}>
          <div {...langProps(langs.left)} className={styles.hintLeft}>
            {STRINGS[langs.left].hint}
          </div>
          <div {...langProps(langs.right)} className={styles.hintRight}>
            {STRINGS[langs.right].hint}
          </div>
        </div>
      )}
    </main>
  );
};
