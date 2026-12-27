// Downloads the translation and speech models listed in the models.json files into public/models/.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const root = new URL('../', import.meta.url);
const LISTS = ['src/translation/models.json', 'src/speech/models.json'];

/** The app expects the same parts and names. See `partsOf` in src/modelStore.ts. */
const PART_SIZE = 32 * 1024 * 1024;

const hash = (data) => createHash('sha256').update(data).digest('hex');

const fetchFile = async (model, kind, url, { size, sha256 }) => {
  const count = Math.ceil(size / PART_SIZE);
  const targets = Array.from({ length: count }, (_, part) => {
    const name = `${kind}-${sha256.slice(0, 8)}${count > 1 ? `.${part}` : ''}.bin`;
    return new URL(`public/models/${model}/${name}`, root);
  });
  const existing = await Promise.all(targets.map((target) => readFile(target))).catch(() => null);
  if (existing && hash(Buffer.concat(existing)) === sha256) return;

  const response = await fetch(url);
  if (!response.ok) throw new Error(`${model} ${kind}: ${response.status} from ${response.url}`);
  const data = Buffer.from(await response.arrayBuffer());
  if (hash(data) !== sha256) throw new Error(`${model} ${kind}: the download isn't the file that was expected`);
  await mkdir(dirname(targets[0].pathname), { recursive: true });
  await Promise.all(
    targets.map((target, part) => writeFile(target, data.subarray(part * PART_SIZE, (part + 1) * PART_SIZE))),
  );
  console.log(`${model} ${kind}: ${(data.length / 1e6).toFixed(1)} MB`);
};

const lists = await Promise.all(LISTS.map(async (list) => JSON.parse(await readFile(new URL(list, root), 'utf8'))));
const files = lists.flatMap(({ source, models }) =>
  Object.entries(models).flatMap(([model, kinds]) =>
    Object.entries(kinds).map(([kind, file]) => [model, kind, new URL(file.path, `${source}/`), file]),
  ),
);
const next = async () => {
  for (let file = files.shift(); file; file = files.shift()) await fetchFile(...file);
};
await Promise.all(Array.from({ length: 6 }, next));
console.log('All models are in public/models/');
