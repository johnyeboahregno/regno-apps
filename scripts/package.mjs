// Pack the SvelteKit build into dist/apps-build.tgz for the k8s update job (see docs/deploy.md).
// adapter-node bundles every dependency, so the archive needs no node_modules. It also carries the holding page
// (build/prerendered/holding.html), which the update job loads into its own ConfigMap.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
// A ConfigMap is limited to 1 MiB, and binary data is stored base64-encoded (4/3 larger).
const LIMIT = 700 * 1024;

if (!existsSync(join(root, 'build', 'prerendered', 'holding.html'))) {
  console.error('build/prerendered/holding.html is missing. Run: npm run build');
  process.exit(1);
}
const stage = join(root, 'dist', 'stage');
rmSync(stage, { recursive: true, force: true });
mkdirSync(stage, { recursive: true });
cpSync(join(root, 'build'), join(stage, 'build'), { recursive: true });
writeFileSync(join(stage, 'package.json'), JSON.stringify({ name: 'regno-apps', private: true, type: 'module' }, null, 2) + '\n');

const out = join(root, 'dist', 'apps-build.tgz');
execFileSync('tar', ['--sort=name', '--owner=0', '--group=0', '--numeric-owner', '--mtime=@0', '-czf', out, '-C', stage, '.']);
rmSync(stage, { recursive: true, force: true });

const size = statSync(out).size;
console.log(`dist/apps-build.tgz: ${(size / 1024).toFixed(0)} KiB (limit ${LIMIT / 1024} KiB)`);
if (size > LIMIT) {
  console.error('Too large for a ConfigMap. Move to a container image.');
  process.exit(1);
}
