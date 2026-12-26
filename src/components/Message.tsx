import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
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
import { useLiveTranslation, useTranslation, type Translation as TranslationState } from '../translation/useTranslation';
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
  const { side, text, lang, sentAt, edited, translation } = message;
  const otherLang = langs[otherSide(side)];
  const [checking, setChecking] = useState(false);
  const canCheck = translation?.lang === otherLang;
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
            {canCheck && (
              <button type="button" aria-expanded={checking} className={styles.check} onClick={() => setChecking(!checking)}>
                {t.check}
              </button>
            )}
          </>
        )
      }
    >
      {editing ? (
        <EditForm lang={lang} text={text} onSave={onSave} onCancel={onCancel} />
      ) : (
        <TranslatedBubble
          message={message}
          otherLang={otherLang}
          onTranslated={onTranslated}
          onSettled={onSettled}
        >
          {checking && canCheck && <BackTranslation translation={translation} lang={lang} />}
        </TranslatedBubble>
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
      <Bubble lang={lang} text={text}>
        <TranslationText
          lang={otherLang}
          translation={translation ? { status: 'done', text: translation } : { status: 'loading' }}
        />
      </Bubble>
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
  children: ReactNode;
}

/** A bubble whose translation is made on this device, unless it was saved with the message. */
const TranslatedBubble = ({ message, otherLang, onTranslated, onSettled, children }: TranslatedBubbleProps) => {
  const { text, lang } = message;
  const saved = message.translation?.lang === otherLang ? message.translation.text : undefined;
  const translation = useTranslation(text, lang, otherLang, saved);
  const { status } = translation;

  useLayoutEffect(() => {
    if (isSettled(translation)) onSettled?.();
  }, [status]);

  useEffect(() => {
    if (translation.status === 'done' && saved === undefined) onTranslated({ lang: otherLang, text: translation.text });
  }, [message, otherLang, status]);

  return (
    <Bubble lang={lang} text={text}>
      <TranslationText lang={otherLang} translation={translation} />
      {children}
    </Bubble>
  );
};

interface BackTranslationProps {
  translation: Translation;
  /** The language of the message itself. */
  lang: Lang;
}

/** What the translation says, in the speaker's own language. If that is wrong, so may the translation be. */
const BackTranslation = ({ translation, lang }: BackTranslationProps) => {
  const back = useTranslation(translation.text, translation.lang, lang);
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (isSettled(back)) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [back.status]);

  return (
    <div ref={ref} className={styles.back}>
      <div {...langProps(lang)} className={styles.backLabel}>
        {STRINGS[lang].translatedBack}
      </div>
      <TranslationText lang={lang} translation={back} />
    </div>
  );
};

const isSettled = ({ status }: TranslationState) => status !== 'loading' && status !== 'downloading';

/** A translation into `lang`, or what is happening to it. */
const TranslationText = ({ lang, translation }: { lang: Lang; translation: TranslationState }) => (
  <div {...langProps(lang)} className={translation.status === 'done' ? styles.translation : styles.note}>
    <TranslationContent lang={lang} translation={translation} />
  </div>
);

const TranslationContent = ({ lang, translation }: { lang: Lang; translation: TranslationState }) => {
  const t = STRINGS[lang];
  switch (translation.status) {
    case 'done':
      return translation.text;
    case 'loading':
      return t.translating;
    case 'downloading':
      return (
        <>
          {/* Hidden so that screen readers don't read out every step. */}
          {t.downloadingLanguage} <span aria-hidden>{formatPercent(translation.progress, lang)}</span>
        </>
      );
    case 'needsPress':
      return (
        <button type="button" className={styles.noteButton} onClick={translation.start}>
          {t.translate}
        </button>
      );
    case 'unavailable':
      return t.translationUnavailable;
    case 'failed':
      return (
        <span className={styles.failed}>
          {t.translationFailed}
          <button type="button" className={styles.noteButton} onClick={translation.retry}>
            {t.tryAgain}
          </button>
        </span>
      );
  }
};

interface BubbleProps {
  lang: Lang;
  text: string;
  children: ReactNode;
}

const Bubble = ({ lang, text, children }: BubbleProps) => (
  <div className={styles.bubble}>
    <div {...langProps(lang)} className={styles.original}>
      {text}
    </div>
    {children}
  </div>
);
