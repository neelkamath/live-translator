import type { Lang } from '../i18n/strings';
import list from './models.json';

export interface ModelFile {
  size: number;
  sha256: string;
}

/** Each model translates one way, such as `en-es`. */
export type ModelName = keyof typeof list.models;

/** Mozilla's models, as used by Firefox. `npm run models` downloads them. */
export const MODELS: Record<ModelName, Record<string, ModelFile>> = list.models;

export const MODEL_NAMES = Object.keys(MODELS) as ModelName[];

export const modelSize = (model: ModelName) =>
  Object.values(MODELS[model]).reduce((total, { size }) => total + size, 0);

/** The models that lead from one language to another. All of them translate to or from English. */
export const modelPath = (from: Lang, to: Lang) =>
  (from === 'en' || to === 'en' ? [`${from}-${to}`] : [`${from}-en`, `en-${to}`]) as ModelName[];
