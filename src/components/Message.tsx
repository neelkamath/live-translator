import { useEffect, useLayoutEffect, type ReactNode } from 'react';
import { sideOf } from '../conversation/reducer';
import {
  otherSide,
  type Message,
  type PerSide,
  type Side,
  type Translation,
  type Utterance,
} from '../conversation/types';
import { formatPercent, formatTime, langProps } from '../i18n/format';
import { STRINGS, type Lang } from '../i18n/strings';
import { useLiveTranslation, useTranslation } from '../translation/useTranslation';
import { EditForm } from './EditForm';
import styles from './Message.module.css';

interface SentMessageProps {
  message: Message;
  langs: PerSide<Lang>;
  editing: boolean;
  onEdit: () => void;
  onSave: (text: string) => void;
  onCancel: () => void;
  onSwitchSide: () => void;
  onTranslated: (translation: Translation) => void;
  /** Called when a translation arrives or fails, which can change the message's height. */
  onSettled?: () => void;
}

export const SentMessage = ({
  message,
  langs,
  editing,
  onEdit,
  onSave,
  onCancel,
  onSwitchSide,
  onTranslated,
  onSettled,
}: SentMessageProps) => {
  const { side, text, lang, sentAt, edited } = message;
  const t = STRINGS[lang];

  return (
    <Row
      side={side}
      lang={lang}
      status={formatTime(sentAt, lang) + (edited ? ` · ${t.edited}` : '')}
      actions={
        !editing && (
          <>
            <button type="button" className={styles.edit} onClick={onEdit}>
              {t.edit}
            </button>
            <button type="button" className={styles.switchSide} onClick={onSwitchSide}>
              {t.switchSide}
            </button>
          </>
        )
      }
    >
      {editing ? (
        <EditForm lang={lang} text={text} onSave={onSave} onCancel={onCancel} />
      ) : (
        <TranslatedBubble
          message={message}
          otherLang={langs[otherSide(side)]}
          onTranslated={onTranslated}
          onSettled={onSettled}
        />
      )}
    </Row>
  );
};

interface LiveMessageProps extends Pick<SentMessageProps, 'langs' | 'onSettled'> {
  utterance: Utterance;
}

/** What someone is saying right now. */
export const LiveMessage = ({ utterance, langs, onSettled }: LiveMessageProps) => {
  const [{ lang, text }] = utterance.transcripts;
  const side = sideOf(lang, langs);
  const otherLang = langs[otherSide(side)];
  const translation = useLiveTranslation(text, lang, otherLang);
  useLayoutEffect(() => onSettled?.(), [translation]);

  return (
    <Row side={side} lang={lang} status={STRINGS[lang].listening}>
      <Bubble
        lang={lang}
        text={text}
        otherLang={otherLang}
        translation={translation}
        note={translation ? undefined : STRINGS[otherLang].translating}
      />
    </Row>
  );
};

interface RowProps {
  side: Side;
  lang: Lang;
  status: string;
  actions?: ReactNode;
  children: ReactNode;
}

const Row = ({ side, lang, status, actions, children }: RowProps) => (
  <div data-side={side} className={styles.row}>
    {children}
    <div {...langProps(lang)} className={styles.status}>
      <span>{status}</span>
      {actions}
    </div>
  </div>
);

interface TranslatedBubbleProps extends Pick<SentMessageProps, 'message' | 'onTranslated' | 'onSettled'> {
  otherLang: Lang;
}

/** A bubble whose translation is made on this device, unless it was saved with the message. */
const TranslatedBubble = ({ message, otherLang, onTranslated, onSettled }: TranslatedBubbleProps) => {
  const { text, lang } = message;
  const saved = message.translation?.lang === otherLang ? message.translation.text : undefined;
  const translation = useTranslation(text, lang, otherLang, saved);
  const { status } = translation;
  const bubble = { lang, text, otherLang };
  const t = STRINGS[otherLang];

  useLayoutEffect(() => {
    if (status !== 'loading' && status !== 'downloading') onSettled?.();
  }, [status]);

  useEffect(() => {
    if (translation.status === 'done' && saved === undefined) onTranslated({ lang: otherLang, text: translation.text });
  }, [message, otherLang, status]);

  switch (status) {
    case 'done':
      return <Bubble {...bubble} translation={translation.text} />;
    case 'loading':
      return <Bubble {...bubble} note={t.translating} />;
    case 'downloading':
      return (
        <Bubble
          {...bubble}
          note={
            <>
              {/* Hidden so that screen readers don't read out every step. */}
              {t.downloadingLanguage} <span aria-hidden>{formatPercent(translation.progress, bubble.otherLang)}</span>
            </>
          }
        />
      );
    case 'needsPress':
      return (
        <Bubble
          {...bubble}
          note={
            <button type="button" className={styles.noteButton} onClick={translation.start}>
              {t.translate}
            </button>
          }
        />
      );
    case 'unavailable':
      return <Bubble {...bubble} note={t.translationUnavailable} />;
    case 'failed':
      return (
        <Bubble
          {...bubble}
          note={
            <span className={styles.failed}>
              {t.translationFailed}
              <button type="button" className={styles.noteButton} onClick={translation.retry}>
                {t.tryAgain}
              </button>
            </span>
          }
        />
      );
  }
};

interface BubbleProps {
  lang: Lang;
  text: string;
  otherLang: Lang;
  translation?: string;
  /** Takes the translation's place while there is none. */
  note?: ReactNode;
}

const Bubble = ({ lang, text, otherLang, translation, note }: BubbleProps) => (
  <div className={styles.bubble}>
    <div {...langProps(lang)} className={styles.original}>
      {text}
    </div>
    <div {...langProps(otherLang)} className={note ? styles.note : styles.translation}>
      {note ?? translation}
    </div>
  </div>
);
