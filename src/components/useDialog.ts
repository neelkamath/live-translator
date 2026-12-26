import { useEffect, useLayoutEffect, useRef, type KeyboardEvent } from 'react';

/** Props for the root of an overlay: takes focus as it opens, gives it back as it closes, and closes on Escape. */
export const useDialog = (onClose: () => void) => {
  const ref = useRef<HTMLElement>(null);
  const opener = useRef<Element | null>(null);

  useLayoutEffect(() => {
    opener.current ??= document.activeElement;
    ref.current?.focus();
  }, []);

  // A passive effect, so that the screen underneath is no longer inert by the time it runs.
  useEffect(
    () => () => {
      if (opener.current instanceof HTMLElement) opener.current.focus();
    },
    [],
  );

  return {
    ref,
    role: 'dialog',
    'aria-modal': true,
    tabIndex: -1,
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    },
  } as const;
};
