import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { extname } from 'node:path';

const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0');
const first = new Map();
console.log('Path,Bytes,Format,Review,Duplicate of,SHA256');
for (const path of files) {
  if (!/\.(png|jpe?g|svg|gif|avif|webp|glb|gltf|obj|mtl|ktx2|fbx|bmp|tiff?|ico)$/i.test(path)) continue;
  if (path.startsWith('docs/ui-v2/phase-4/')) continue;
  const bytes = readFileSync(path);
  const hash = createHash('sha256').update(bytes).digest('hex');
  const type = bytes.readUInt16BE(0) === 0xffd8 ? 'jpeg' : extname(path).slice(1);
  const review = path.startsWith('docs/') ? 'Reference only'
    : path.startsWith('tmp/') ? 'Exclude - no provenance'
    : first.has(hash) ? 'Duplicate - check callers'
    : path.startsWith('public/art/v2/') ? 'Original V2'
    : path.startsWith('public/hub-tiles/') ? 'Review style and file type before reuse'
    : /sprites|textures|gig-demo-3d/.test(path) ? 'Keep with existing renderer'
    : bytes.length > 250000 ? 'Review compression'
    : 'Retain in existing use';
  console.log([path, bytes.length, type, review, first.get(hash) ?? '', hash].map(value => '"' + String(value).replaceAll('"', '""') + '"').join(','));
  if (!first.has(hash)) first.set(hash, path);
}
