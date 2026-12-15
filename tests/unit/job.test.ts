// deploy/regno-job-apps-update loads the build archive into a ConfigMap. A client-side `kubectl apply` stores the whole object
// in the last-applied-configuration annotation (limit 256 KiB), which the base64 archive exceeds, so the first deploy failed
// with "metadata.annotations: Too long". The build must be loaded with a server-side apply.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const job = readFileSync('deploy/regno-job-apps-update', 'utf8');
// Join continuation lines so a piped command reads as one line.
const lines = job.replace(/\\\n\s*/g, ' ').split('\n');

describe('deploy/regno-job-apps-update', () => {
  it('loads the build ConfigMap with a server-side apply', () => {
    const load = lines.find((l) => l.includes('configmap regno-apps-build'));
    expect(load).toBeDefined();
    expect(load).toMatch(/\|\s*\$K apply --server-side --force-conflicts\b/);
  });

  it('never client-side applies the build archive', () => {
    for (const l of lines.filter((l) => l.includes('build.tgz') && l.includes('apply'))) {
      expect(l).toContain('--server-side');
    }
  });
});
