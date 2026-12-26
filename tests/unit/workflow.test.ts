// .github/workflows/deploy.yml (#24): what makes the deploy safe. The workflow is read as data, not run.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const text = readFileSync('.github/workflows/deploy.yml', 'utf8');
const wf = parse(text) as any;
const check = wf.jobs.check;
const deploy = wf.jobs.deploy;
const runSteps = (job: any): string => job.steps.map((s: any) => s.run ?? '').join('\n');

describe('.github/workflows/deploy.yml', () => {
  it('checks pushes to master and pull requests, and runs by hand', () => {
    expect(Object.keys(wf.on).sort()).toEqual(['pull_request', 'push', 'workflow_dispatch']);
    expect(wf.on.push.branches).toEqual(['master']);
  });

  it('the deploy job is kept away from pull requests: only a push to master reaches the server', () => {
    expect(deploy.if).toMatch(/github\.event_name != 'pull_request'/);
    expect(deploy.if).toMatch(/github\.ref == 'refs\/heads\/master'/);
  });

  it('reads the repository only (no write permissions for the token)', () => {
    expect(wf.permissions).toEqual({ contents: 'read' });
  });

  it('checks on GitHub\'s own runner: tests, type check, build and the browser tests', () => {
    expect(check['runs-on']).toBe('ubuntu-latest');
    const run = runSteps(check);
    expect(run).toMatch(/npm test/);
    expect(run).toMatch(/npm run check/);
    expect(run).toMatch(/npm run build/);
    expect(run).toMatch(/npm run test:e2e/);
  });

  it('deploys only from master, after the checks, on this server\'s runner with the apps label', () => {
    expect(deploy.needs).toBe('check');
    expect(deploy.if).toMatch(/refs\/heads\/master/);
    expect(deploy['runs-on']).toEqual(['self-hosted', 'linux', 'apps']);
    expect(deploy.if).toMatch(/push|refs\/heads\/master/);
  });

  it('never uses actions/checkout on the server runner (its seccomp filter blocks it): the code is updated with git', () => {
    const uses = deploy.steps.map((s: any) => s.uses ?? '').filter(Boolean);
    expect(uses).toEqual([]);
    expect(runSteps(deploy)).toMatch(/git merge --ff-only origin\/master/);
  });

  it('runs every deploy step in the server clone, not the runner\'s empty workspace', () => {
    expect(deploy.defaults?.run?.['working-directory']).toBe('/home/regno-agent/work/regno-apps');
    for (const step of deploy.steps) {
      const dir = step['working-directory'];
      if (dir !== undefined) expect(dir).toBe('/home/regno-agent/work/regno-apps');
    }
  });

  it('puts the server clone on master before fast-forwarding, and stops rather than switch over uncommitted work', () => {
    const update = deploy.steps.find((s: any) => s.name === 'Update the code on the server').run as string;
    const dirtyCheck = update.indexOf('git diff --quiet');
    const checkout = update.indexOf('git checkout --quiet master');
    const merge = update.indexOf('git merge --ff-only origin/master');
    expect(dirtyCheck).toBeGreaterThan(-1);
    expect(update).toMatch(/git diff --cached --quiet/);
    expect(checkout).toBeGreaterThan(dirtyCheck);
    expect(merge).toBeGreaterThan(checkout);
    expect(update).toMatch(/exit 1/);
  });

  it('asks the root job for the deploy, and waits for its result', () => {
    const run = runSteps(deploy);
    expect(run).toMatch(/touch \$JOBS\/trigger\/apps-update/);
    expect(run).toMatch(/status\/apps-update\.result/);
    expect(run).toMatch(/success exit=0/);
  });

  it('builds the snapshot from a secret, never from a value written into the file, and fails without it', () => {
    expect(text).not.toMatch(/DIRECTORY_ORGS:\s*[a-z]/i);
    expect(text).toMatch(/DIRECTORY_ORGS: \$\{\{ secrets\.DIRECTORY_ORGS \}\}/);
    expect(runSteps(deploy)).toMatch(/DIRECTORY_ORGS:?.*missing|\[ -n "\$DIRECTORY_ORGS" \]/);
  });

  it('checks the live site after the deploy', () => {
    expect(runSteps(deploy)).toMatch(/https:\/\/apps\.regno\.ai\/healthz/);
  });

  it('serializes deploys and never cancels one in progress', () => {
    expect(wf.concurrency.group).toBe('apps-deploy');
    expect(wf.concurrency['cancel-in-progress']).toBe(false);
  });
});
