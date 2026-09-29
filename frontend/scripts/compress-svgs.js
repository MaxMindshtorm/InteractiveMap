import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';

const stages = join(import.meta.dir, '..', 'dist', 'assets', 'stages');
for (const file of readdirSync(stages).filter((name) => /^stage\d+\.svg$/.test(name))) {
  const source = readFileSync(join(stages, file));
  const compressed = gzipSync(source, { level: 9, mtime: 0 });
  if (!gunzipSync(compressed).equals(source)) throw new Error(`${file}: round-trip mismatch`);
  if (compressed.length > 350_000) throw new Error(`${file}: exceeds 350 kB compressed budget`);
  writeFileSync(join(stages, `${file}.gz`), compressed);
  process.stdout.write(`${file}: ${source.length} -> ${compressed.length} bytes\n`);
}
