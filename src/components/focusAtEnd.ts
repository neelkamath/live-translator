/** A ref that puts the cursor at the end of a text area as it appears. */
export const focusAtEnd = (textarea: HTMLTextAreaElement | null) => {
  if (!textarea) return;
  textarea.focus();
  textarea.setSelectionRange(textarea.value.length, textarea.value.length);
};
