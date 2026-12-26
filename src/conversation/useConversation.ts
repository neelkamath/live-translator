import { useCallback, useEffect, useReducer, useRef } from 'react';
import { listen } from '../speech/listen';
import { readBackup } from './backup';
import { initialState, isPaused, reduce, type Action, type Env, type State } from './reducer';
import { addSaved, deleteSaved, loadConversations, loadLastOpen, saveOpen, subscribeToOtherTabs } from './storage';

/**
 * The conversation's state, plus what follows from it: the microphone listens for whatever the state
 * says, and every change is saved in this browser.
 */
export const useConversation = () => {
  const [state, dispatchWithEnv] = useReducer(
    (current: State, { action, env }: { action: Action; env: Env }) => reduce(current, action, env),
    undefined,
    () => initialState(loadConversations(), loadLastOpen(), { now: Date.now() }),
  );

  const dispatch = useCallback((action: Action) => dispatchWithEnv({ action, env: { now: Date.now() } }), []);

  const { current: conversation, listening } = state;

  useEffect(() => saveOpen(conversation), [conversation]);

  useEffect(
    () =>
      subscribeToOtherTabs({
        onSave: () => dispatch({ type: 'savedElsewhere', conversations: loadConversations() }),
        onDelete: (id) => dispatch({ type: 'deleteConversation', id }),
      }),
    [dispatch],
  );

  const deleteConversation = (id: number) => {
    deleteSaved(id);
    dispatch({ type: 'deleteConversation', id });
  };

  /** Adds what a backup has and this browser doesn't. Whether it worked. */
  const restoreBackup = async (file: File) => {
    const conversations = await readBackup(file);
    if (!conversations || !addSaved(conversations)) return false;
    dispatch({ type: 'restored', conversations });
    return true;
  };

  const { left, right } = conversation.langs;
  const id = listening?.id;
  const who = listening?.who;
  const finishing = listening?.finishing;
  const paused = isPaused(state);
  const session = useRef<ReturnType<typeof listen>>(null);

  useEffect(() => {
    if (id === undefined || who === undefined || paused) return;
    const current = listen({
      langs: who === 'both' ? [left, right] : [who === 'left' ? left : right],
      once: who !== 'both',
      onTurn: (langs) => dispatch({ type: 'turn', id, langs }),
      onHearing: (transcripts) => dispatch({ type: 'hearing', id, transcripts }),
      onHeard: (transcripts) => dispatch({ type: 'heard', id, transcripts }),
      onStop: (reason) => dispatch({ type: 'stopped', id, reason }),
    });
    session.current = current;
    return current.cancel;
  }, [id, who, paused, left, right, dispatch]);

  useEffect(() => {
    if (finishing) session.current?.finish();
  }, [finishing]);

  return { state, dispatch, deleteConversation, restoreBackup };
};
