import type { Lang } from '../i18n/strings';
import { totalSize, type ModelFiles } from '../modelStore';
import list from './models.json';

/** Each model translates one way, such as `en-es`. */
export type ModelName = keyof typeof list.models;

/** Mozilla's models, as used by Firefox. `npm run models` downloads them. */
export const MODELS: Record<ModelName, ModelFiles> = list.models;

export const modelSize = (model: ModelName) => totalSize(MODELS[model]);

/** The models that lead from one language to another. All of them translate to or from English. */
export const modelPath = (from: Lang, to: Lang) =>
  (from === 'en' || to === 'en' ? [`${from}-${to}`] : [`${from}-en`, `en-${to}`]) as ModelName[];
