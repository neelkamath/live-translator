/** The parts of the engine that this app uses. */

interface Deletable {
  /** Frees its memory, which nothing else does. */
  delete(): void;
}

interface Vector<T> extends Deletable {
  push_back(item: T): void;
}

export interface AlignedMemory extends Deletable {
  getByteArrayView(): Uint8Array;
}

export type TranslationModel = Deletable;

interface Responses extends Deletable {
  get(index: number): { getTranslatedText(): string };
}

interface ResponseOptions {
  qualityScores: boolean;
  alignment: boolean;
  html: boolean;
}

interface BlockingService extends Deletable {
  translate(model: TranslationModel, input: Vector<string>, options: Vector<ResponseOptions>): Responses;
  translateViaPivoting(
    first: TranslationModel,
    second: TranslationModel,
    input: Vector<string>,
    options: Vector<ResponseOptions>,
  ): Responses;
}

export interface Bergamot {
  AlignedMemory: new (size: number, alignment: number) => AlignedMemory;
  AlignedMemoryList: new () => Vector<AlignedMemory>;
  VectorString: new () => Vector<string>;
  VectorResponseOptions: new () => Vector<ResponseOptions>;
  BlockingService: new (options: { cacheSize: number }) => BlockingService;
  TranslationModel: new (
    from: string,
    to: string,
    config: string,
    model: AlignedMemory,
    shortlist: AlignedMemory | null,
    vocabs: Vector<AlignedMemory>,
    qualityModel: null,
  ) => TranslationModel;
}

interface Options {
  INITIAL_MEMORY: number;
  wasmBinary: ArrayBuffer;
  print: (message: string) => void;
  onAbort: (reason: unknown) => void;
  onRuntimeInitialized: () => void;
}

export type LoadBergamot = (options: Options) => Bergamot;
