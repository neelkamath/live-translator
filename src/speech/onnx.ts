import { InferenceSession } from 'onnxruntime-web/wasm';

/*
 * Model files are protocol buffers. In those, everything is a field: its number and kind, and
 * then, for most, a length and that many bytes, which may be fields again.
 */

/** The numbers of the fields that matter here, from onnx.proto. */
const MODEL_GRAPH = 7;
const GRAPH_TABLE = 5;
const GRAPH_INPUT = 11;
const TABLE_NAME = 8;
const TABLE_DATA = 9;
const TABLE_ELSEWHERE = 13;
const TABLE_LOCATION = 14;

/** Smaller tables can stay where they are. */
const LEAST_BYTES = 1024;
const WEIGHTS = 'weights';

interface Field {
  number: number;
  /** Where the field begins, where its content does, and where both end. */
  from: number;
  start: number;
  end: number;
}

const readFields = (bytes: Uint8Array, start: number, end: number) => {
  const fields: Field[] = [];
  let at = start;
  const readNumber = () => {
    let value = 0;
    for (let unit = 1; ; unit *= 128) {
      const byte = bytes[at++];
      value += (byte & 127) * unit;
      if (byte < 128) return value;
    }
  };
  while (at < end) {
    const from = at;
    const tag = readNumber();
    const kind = tag & 7;
    if (kind === 0) readNumber();
    const length = kind === 0 ? 0 : kind === 1 ? 8 : kind === 2 ? readNumber() : 4;
    fields.push({ number: tag >>> 3, from, start: at, end: at + length });
    at += length;
  }
  return fields;
};

const writeNumber = (value: number) => {
  const bytes: number[] = [];
  for (let rest = value; ; rest = Math.floor(rest / 128)) {
    if (rest < 128) return [...bytes, rest];
    bytes.push((rest % 128) | 128);
  }
};

const writeField = (number: number, content: number[]) => [
  ...writeNumber(number * 8 + 2),
  ...writeNumber(content.length),
  ...content,
];

const writeText = (number: number, text: string) => writeField(number, [...new TextEncoder().encode(text)]);

/** An input of numbers in rows and columns, as many as there are. */
const writeInput = (name: string) => {
  const shape = ['rows', 'columns'].flatMap((dimension) => writeField(1, writeText(2, dimension)));
  const float = [1 * 8, 1];
  return writeField(GRAPH_INPUT, [
    ...writeText(1, name),
    ...writeField(2, writeField(1, [...float, ...writeField(2, shape)])),
  ]);
};

/** The model without its tables, which make up nearly all of it. It says where in the file they are. */
const withoutTables = (file: Uint8Array<ArrayBuffer>, inputInsteadOf?: string) => {
  const copy = ({ from, end }: Field) => file.subarray(from, end);

  const moveTable = (table: Field) => {
    const fields = readFields(file, table.start, table.end);
    const name = fields.find(({ number }) => number === TABLE_NAME);
    if (name && new TextDecoder().decode(file.subarray(name.start, name.end)) === inputInsteadOf) {
      return Uint8Array.from(writeInput(inputInsteadOf));
    }
    const data = fields.find(({ number }) => number === TABLE_DATA);
    if (!data || data.end - data.start < LEAST_BYTES) return copy(table);
    const place = { location: WEIGHTS, offset: data.start, length: data.end - data.start };
    return Uint8Array.from(
      writeField(GRAPH_TABLE, [
        ...fields.filter((field) => field !== data).flatMap((field) => [...copy(field)]),
        ...Object.entries(place).flatMap(([key, value]) =>
          writeField(TABLE_ELSEWHERE, [...writeText(1, key), ...writeText(2, String(value))]),
        ),
        TABLE_LOCATION * 8,
        1,
      ]),
    );
  };

  const model = readFields(file, 0, file.length);
  const graph = model.find(({ number }) => number === MODEL_GRAPH)!;
  const parts = readFields(file, graph.start, graph.end).map((field) =>
    field.number === GRAPH_TABLE ? moveTable(field) : copy(field),
  );
  const size = parts.reduce((total, { length }) => total + length, 0);
  return new Blob([
    ...model.filter((field) => field !== graph).map(copy),
    Uint8Array.from([...writeNumber(MODEL_GRAPH * 8 + 2), ...writeNumber(size)]),
    ...parts,
  ]).arrayBuffer();
};

/**
 * Loads a model. Its tables are handed over separately, since a phone may not have the memory for
 * the several copies that are made of the rest. The table called `inputInsteadOf` becomes an input.
 */
export const openModel = async (
  file: Uint8Array<ArrayBuffer>,
  options: InferenceSession.SessionOptions,
  inputInsteadOf?: string,
) =>
  InferenceSession.create(new Uint8Array(await withoutTables(file, inputInsteadOf)), {
    ...options,
    externalData: [{ path: WEIGHTS, data: file }],
  });
