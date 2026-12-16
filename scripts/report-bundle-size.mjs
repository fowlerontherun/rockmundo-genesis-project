import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = resolve(process.argv[2] ?? 'dist');
const manifest = JSON.parse(readFileSync(resolve(root, '.vite/manifest.json'), 'utf8'));
const sizes = new Map();
function size(file) {
  if (!sizes.has(file)) {
    const path = resolve(root, file);
    sizes.set(file, { bytes: statSync(path).size, gzip: gzipSync(readFileSync(path)).length });
  }
  return sizes.get(file);
}
function closure(key, seen = new Set(), files = new Set()) {
  if (seen.has(key)) return files;
  seen.add(key);
  const chunk = manifest[key];
  if (!chunk) throw new Error('Missing manifest chunk: ' + key);
  files.add(chunk.file);
  for (const css of chunk.css ?? []) files.add(css);
  for (const dependency of chunk.imports ?? []) closure(dependency, seen, files);
  return files;
}
function totals(files) {
  return [...files].reduce((sum, file) => {
    const item = size(file);
    return { bytes: sum.bytes + item.bytes, gzip: sum.gzip + item.gzip };
  }, { bytes: 0, gzip: 0 });
}
const entries = Object.entries(manifest).filter(([, chunk]) => chunk.isEntry);
if (!entries.length) throw new Error('No production entry points found');
const initialFiles = new Set();
const entryReports = entries.map(([key]) => {
  const files = closure(key);
  for (const file of files) initialFiles.add(file);
  return { entry: key, files: files.size, ...totals(files) };
});
const chunks = [...new Set(Object.values(manifest).map(chunk => chunk.file).filter(file => /\.m?js$/.test(file)))];
const largest = chunks.map(file => ({ file, initial: initialFiles.has(file), ...size(file) }))
  .sort((a, b) => b.bytes - a.bytes).slice(0, 20);
console.log(JSON.stringify({ entries: entryReports, javascript: totals(chunks), largest }, null, 2));
