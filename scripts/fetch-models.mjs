// Downloads the translation models listed in src/translation/models.json into public/models/.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const root = new URL('../', import.meta.url);
const { source, models } = JSON.parse(await readFile(new URL('src/translation/models.json', root), 'utf8'));

const hash = (data) => createHash('sha256').update(data).digest('hex');

const fetchFile = async (pair, kind, { path, sha256 }) => {
  // The app asks for the same name. See `modelUrl` in src/translation/engine.worker.ts.
  const target = new URL(`public/models/${pair}/${kind}-${sha256.slice(0, 8)}.bin`, root);
  const existing = await readFile(target).catch(() => null);
  if (existing && hash(existing) === sha256) return;

  const response = await fetch(`${source}/${path}`);
  if (!response.ok) throw new Error(`${pair} ${kind}: ${response.status} from ${response.url}`);
  const data = Buffer.from(await response.arrayBuffer());
  if (hash(data) !== sha256) throw new Error(`${pair} ${kind}: the download isn't the file that was expected`);
  await mkdir(dirname(target.pathname), { recursive: true });
  await writeFile(target, data);
  console.log(`${pair} ${kind}: ${(data.length / 1e6).toFixed(1)} MB`);
};

const files = Object.entries(models).flatMap(([pair, kinds]) =>
  Object.entries(kinds).map(([kind, file]) => [pair, kind, file]),
);
const next = async () => {
  for (let file = files.shift(); file; file = files.shift()) await fetchFile(...file);
};
await Promise.all(Array.from({ length: 6 }, next));
console.log('All models are in public/models/');
