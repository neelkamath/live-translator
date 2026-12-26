import styles from './App.module.css';
import { Composer } from './components/Composer';
import { History } from './components/History';
import { LanguageBar } from './components/LanguageBar';
import { LanguagePicker } from './components/LanguagePicker';
import { ListeningNote } from './components/ListeningNote';
import { TalkControls } from './components/TalkControls';
import { Thread } from './components/Thread';
import { TopBar } from './components/TopBar';
import { downloadBackup } from './conversation/backup';
import { allConversations, isListeningToBoth, speakingSide } from './conversation/reducer';
import { otherSide, type Side } from './conversation/types';
import { useConversation } from './conversation/useConversation';
import { prepareTranslation } from './translation/translator';

export const App = () => {
  const { state, dispatch, deleteConversation, restoreBackup } = useConversation();
  const { current, field, overlay } = state;
  const { langs } = current;

  const prepareToHear = (side: Side) => prepareTranslation(langs[side], langs[otherSide(side)]);

  return (
    <div className={styles.phone}>
      <div className={styles.screen} inert={overlay !== null}>
        <TopBar
          lang={langs.right}
          onOpenHistory={() => dispatch({ type: 'openOverlay', overlay: { kind: 'history' } })}
          onStartNew={() => dispatch({ type: 'startNew' })}
        />
        <LanguageBar
          langs={langs}
          onPick={(side) => dispatch({ type: 'openOverlay', overlay: { kind: 'pickLanguage', side } })}
        />
        <Thread state={state} dispatch={dispatch} />
        <ListeningNote state={state} />
        {field?.kind === 'compose' ? (
          <Composer
            key={`${field.side}-${langs[field.side]}`}
            side={field.side}
            lang={langs[field.side]}
            onSend={(text) => dispatch({ type: 'send', side: field.side, text })}
            onCancel={() => dispatch({ type: 'closeField' })}
          />
        ) : (
          <TalkControls
            langs={langs}
            speaking={speakingSide(state)}
            autoListening={isListeningToBoth(state)}
            onTalk={(side) => {
              prepareToHear(side);
              dispatch({ type: 'talk', side });
            }}
            onCompose={(side) => {
              prepareToHear(side);
              dispatch({ type: 'openField', field: { kind: 'compose', side } });
            }}
            onToggleListening={() => {
              prepareToHear('left');
              prepareToHear('right');
              dispatch({ type: 'toggleListening' });
            }}
          />
        )}
      </div>

      {overlay?.kind === 'pickLanguage' && (
        <LanguagePicker
          side={overlay.side}
          selected={langs[overlay.side]}
          onChoose={(lang) => dispatch({ type: 'chooseLanguage', side: overlay.side, lang })}
          onClose={() => dispatch({ type: 'closeOverlay' })}
        />
      )}
      {overlay?.kind === 'history' && (
        <History
          lang={langs.right}
          conversations={allConversations(state)}
          currentId={current.id}
          onOpen={(id) => dispatch({ type: 'openConversation', id })}
          onDelete={deleteConversation}
          onBackUp={() => downloadBackup(allConversations(state))}
          onRestore={restoreBackup}
          onStartNew={() => dispatch({ type: 'startNew' })}
          onClose={() => dispatch({ type: 'closeOverlay' })}
        />
      )}
    </div>
  );
};
