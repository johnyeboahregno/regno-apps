import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

// app.html has one inline script (sets the theme before first paint). Allow exactly that script by its hash.
const themeScript = readFileSync('src/app.html', 'utf8').match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? '';
const themeHash = `sha256-${createHash('sha256').update(themeScript).digest('base64')}` as const;

// Build facts for the dashboard. The commit comes from git when there is one (BUILD_COMMIT overrides it).
function commit(): string {
  if (process.env.BUILD_COMMIT) return process.env.BUILD_COMMIT;
  try { return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; }
}
const version = (JSON.parse(readFileSync('package.json', 'utf8')) as { version?: string }).version ?? '';

export default defineConfig({
  define: {
    __BUILD_VERSION__: JSON.stringify(version),
    __BUILD_COMMIT__: JSON.stringify(commit()),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString())
  },
  plugins: [
    sveltekit({
      compilerOptions: {
        runes: ({ filename }) => (filename.split(/[/\\]/).includes('node_modules') ? undefined : true)
      },
      adapter: adapter({ out: 'build', precompress: false }),
      // The holding page is served alone, by a separate server, so its CSS is inlined.
      inlineStyleThreshold: Infinity,
      // SvelteKit adds hashes for its own inline bootstrap script.
      csp: {
        mode: 'hash',
        directives: {
          'default-src': ['none'],
          'script-src': ['self', themeHash],
          'style-src': ['self', 'unsafe-inline'],
          'img-src': ['self', 'https:'],
          'connect-src': ['self'],
          'font-src': ['self'],
          'manifest-src': ['self'],
          'form-action': ['self'],
          'base-uri': ['none'],
          'object-src': ['none']
        }
      }
    })
  ],
  test: { include: ['tests/unit/**/*.test.ts'] }
});
