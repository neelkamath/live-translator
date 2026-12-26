/** Browsers' own bars also cover the page, but never this much of it. */
const LEAST_KEYBOARD_HEIGHT = 150;

/**
 * iPhones slide the keyboard over the page, which would hide the buttons below a text box.
 * While it is open, this gives the app only the height that can still be seen.
 */
export const fitToKeyboard = () => {
  const visible = window.visualViewport;
  const root = document.documentElement;
  if (!visible) return;

  const fit = () => {
    const isZoomed = visible.scale > 1.01;
    if (isZoomed || root.clientHeight - visible.height < LEAST_KEYBOARD_HEIGHT) {
      root.style.removeProperty('--height');
      root.style.removeProperty('--safe-bottom');
      return;
    }
    root.style.setProperty('--height', `${visible.height}px`);
    root.style.setProperty('--safe-bottom', '0px');
    // The page has already been moved up to show the text box.
    window.scrollTo(0, 0);
  };
  visible.addEventListener('resize', fit);
  visible.addEventListener('scroll', fit);
};
