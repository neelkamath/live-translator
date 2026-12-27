import { listenInBrowser } from './browserListener';
import { listenOnDevice } from './deviceListener';
import type { ListenOptions } from './types';

/**
 * Safari has speech recognition, but since iOS 27, cutting it short can leave it deaf for a while
 * (https://bugs.webkit.org/show_bug.cgi?id=321436), and listening for two languages takes cutting
 * it short all the time. Only WebKit has `GestureEvent`, and every browser on an iPhone is WebKit.
 */
const isWebKit = 'GestureEvent' in window;

/** The app's own speech recognition doesn't run in Firefox, which has none either. */
export const canListen = isWebKit || 'SpeechRecognition' in window || 'webkitSpeechRecognition' in window;

/** Listens until it is told to stop, nobody speaks for a while, or something goes wrong. */
export const listen = (options: ListenOptions) =>
  // Other browsers' speech recognition needs a connection.
  canListen && (isWebKit || !navigator.onLine) ? listenOnDevice(options) : listenInBrowser(options);
