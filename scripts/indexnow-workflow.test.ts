import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parse } from 'yaml';

type Step = {
  name: string;
  uses?: string;
  run?: string;
  'continue-on-error'?: boolean;
  'working-directory'?: string;
};

const workflow = parse(readFileSync(new URL('../.github/workflows/deploy-production.yml', import.meta.url), 'utf8'));
const steps: Step[] = workflow.jobs.deploy.steps;

function step(name: string): Step {
  const found = steps.find((entry) => entry.name === name);
  assert.ok(found, `Missing deploy step: ${name}`);
  return found;
}

test('production IndexNow uses the tsx npm script after the existing key file verification', () => {
  const notify = step('Notify IndexNow');
  const commands = (notify.run ?? '').split('\n').map((line) => line.trim());
  const verification = commands.findIndex((line) => /\bcurl\s/.test(line));
  assert.ok(verification >= 0, 'Keep the existing key file verification');
  assert.ok(commands.indexOf('npm run indexnow') > verification, 'Run the npm script after verification');
  assert.ok(!notify.run?.includes('node --experimental-strip-types'), 'Do not bypass the tsx runner');

  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.scripts.indexnow, 'tsx scripts/submit-indexnow.ts');
  assert.ok(pkg.dependencies.tsx, 'tsx must be available as a production dependency');
});

test('production IndexNow installs and runs in the Actions checkout after rollout', () => {
  const setup = step('Setup Node.js for IndexNow');
  const install = step('Install dependencies for IndexNow');
  const notify = step('Notify IndexNow');
  assert.equal(setup.uses, 'actions/setup-node@v4');
  assert.ok(steps.indexOf(step('Roll out release on devbox')) < steps.indexOf(setup));
  assert.ok(steps.indexOf(setup) < steps.indexOf(install));
  assert.ok(steps.indexOf(install) < steps.indexOf(notify));
  assert.equal(install.run, 'npm ci --ignore-scripts');

  for (const entry of [install, notify]) {
    assert.equal(entry['working-directory'], '${{ github.workspace }}', `${entry.name} must use the checkout`);
    assert.ok(!entry.run?.includes('DEPLOY_PATH'), `${entry.name} must not target the production tree`);
    assert.ok(!/\bcd\s/.test(entry.run ?? ''), `${entry.name} must stay in the checkout`);
  }
});

test('IndexNow setup, install, and notification failures cannot fail a successful deploy', () => {
  for (const name of ['Setup Node.js for IndexNow', 'Install dependencies for IndexNow', 'Notify IndexNow']) {
    assert.equal(step(name)['continue-on-error'], true, `${name} must be best effort`);
  }
});
