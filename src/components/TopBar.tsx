import { langProps } from '../i18n/format';
import { STRINGS, type Lang } from '../i18n/strings';
import { MenuIcon } from './Icon';
import styles from './TopBar.module.css';

interface Props {
  lang: Lang;
  onOpenMenu: () => void;
}

export const TopBar = ({ lang, onOpenMenu }: Props) => (
  <div {...langProps(lang)} className={styles.bar}>
    <button type="button" className={styles.menu} aria-haspopup="dialog" onClick={onOpenMenu}>
      <MenuIcon size={20} />
      <span>{STRINGS[lang].menu}</span>
    </button>
  </div>
);
