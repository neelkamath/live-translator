import type { Lang } from '../i18n/strings';
import { openModelStore } from '../modelStore';
import list from './models.json';

/** Each model translates one way, such as `en-es`. */
export type ModelName = keyof typeof list.models;

/** Mozilla's models, as used by Firefox. */
export const MODELS = openModelStore<ModelName>('live-translator/models', list.models);

/** The models that lead from one language to another. All of them translate to or from English. */
export const modelPath = (from: Lang, to: Lang) =>
  (from === 'en' || to === 'en' ? [`${from}-${to}`] : [`${from}-en`, `en-${to}`]) as ModelName[];
