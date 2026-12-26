import { otherSide, type PerSide, type Side } from '../conversation/types';
import { langProps, languageName } from '../i18n/format';
import { STRINGS, type Lang } from '../i18n/strings';
import { ChevronIcon } from './Icon';
import styles from './LanguageBar.module.css';

interface Props {
  langs: PerSide<Lang>;
  onPick: (side: Side) => void;
}

export const LanguageBar = ({ langs, onPick }: Props) => (
  <header className={styles.bar}>
    <LanguageButton side="left" langs={langs} onPick={onPick} />
    <LanguageButton side="right" langs={langs} onPick={onPick} />
  </header>
);

const LanguageButton = ({ side, langs, onPick }: Props & { side: Side }) => {
  const lang = langs[side];
  const otherLang = langs[otherSide(side)];
  const { name, chooseLanguage } = STRINGS[lang];
  return (
    <button
      type="button"
      {...langProps(lang)}
      data-side={side}
      className={styles.language}
      aria-label={`${name} – ${chooseLanguage}`}
      onClick={() => onPick(side)}
    >
      <span className={styles.names}>
        <span>{name}</span>
        <span {...langProps(otherLang)} className={styles.translatedName}>
          {languageName(lang, otherLang)}
        </span>
      </span>
      <ChevronIcon size={16} />
    </button>
  );
};
