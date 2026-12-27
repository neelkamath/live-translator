import { openModelStore } from '../modelStore';
import list from './models.json';

/** Everything the app's own speech recognition needs, for all languages. */
export const { speech: SPEECH_MODEL } = openModelStore('live-translator/speech', list.models);
