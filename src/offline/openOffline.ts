/** Lets the app open without a connection from the next time on. */
export const openOffline = () => {
  // Development servers change files without changing their names.
  if (!import.meta.env.PROD) return;
  navigator.serviceWorker?.register(`${import.meta.env.BASE_URL}service-worker.js`).catch((error: unknown) => {
    console.error(error);
  });
};
